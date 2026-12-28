# Design

## Context

See `proposal.md` for motivation and scope. Before designing, `openspec/specs/` was cross-checked against `src/` and `supabase/migrations/`. The following spec-to-code and constraint drifts shape this design:

- **Calendar date validation (`src/domain/dates.ts`):** `isDateKey` checks only `/^\d{4}-\d{2}-\d{2}$/`, allowing impossible dates like `2026-02-31` that overflow in JS `Date` and fail Postgres `date` parsing.
- **Backup validation vs. Postgres `CHECK`/FK parity (`src/domain/backup.ts`):** `validateAndNormalizeBackup` omits `MAX_*_LENGTH` checks across habits, categories, mood, stress, migraine, and journal bodies, silently clamps `shields.count > 8`, `.slice()`-truncates selected medication/journal fields, allows system-habit keys in `shields.protectedDays`, and keeps case-variant `habit.category` (`"fitness"` vs. `"Fitness"` in `categories`) which violates Postgres `habits_category_fk` during `replace_user_data`.
- **Storage & cloud hydration hygiene (`src/storage/moodStorage.ts`, `stressStorage.ts`, `localStorage.ts`, `cloudRepository.ts`):** `parseMoodState` and `parseStressState` do not deduplicate entry IDs; `localStorage.ts` does not trim habit names or reject whitespace-only IDs; `mapRowsToCloudDataset` does not clamp `shields.count`, drop orphaned/system-habit `protected_days`, canonicalize categories, or validate score ranges.
- **Cloud sync races & lost replace retry (`src/hooks/useCloudSync.ts`, `cloudSyncMachine.ts`):** Rapid state changes cancel the React effect after `pushDiff` has already started on the wire, launching concurrent pushes against stale `lastSynced` (`T0 -> T1 (add) -> T2 (delete)` resurrects deleted rows); Realtime notifications during `syncing` or `error` call `fetchAll()` and overwrite dirty local state; `replaceCloudDataset` silently returns `ok` when `phase !== 'ready'` and falls back to incremental `pushDiff` after a failed `replace_user_data` RPC instead of retrying `replace_user_data`; `syncPreferences` and `syncMigraine` upsert `user_preferences` concurrently inside `Promise.all`.
- **Pain medication archived & future-date guards (`src/domain/painMedications.ts`, `src/components/PainMedicationSection.tsx`):** `createMedicationIntakeRecord` allows logging intakes against archived catalog items, and `PainMedicationSection` leaves the quick-log form enabled when `date > today`.
- **Migraine inline last-note selection (`src/components/MigraineSection.tsx`):** `latestNoteEntryId` compares `updatedAt || createdAt` (so backfilling an earlier episode hides a later episode's note) and renders both onset `note` and `endNote` inline instead of only `endNote`.
- **Journal timeless fallback (`src/domain/journal.ts`):** `localDateTimeToIso` delegates to `parseLocalDate` (`12:00` local noon) instead of `00:00` local start-of-day.
- **Direct domain mutation guards (`src/domain/schedule.ts`, `lifecycle.ts`, `moodHabit.ts`, `migraineHabit.ts`, `journal.ts`):** `addHabit`/`updateHabit` skip `validateHabitInput`; `toggleHabitSlot` allows future/unscheduled dates; `skipOccurrence` accepts `useShield: true` when no Shield/streak applies or on future dates; `removeAddedOccurrence` matches `'moved-in'` via `isAddOverride`, deleting moved completions and orphaning `'moved-out'`; `validateResumeDate` does not call `isDateKey`; `ensureMoodHabit`/`ensureMigraineHabit` strip skip overrides but not add overrides; `addJournalEntry`, `updateJournalEntry`, `archivePainMedicationInCatalog`, `restorePainMedicationInCatalog`, and `createBackupPayload` throw `RangeError` on `new Date(NaN)`.

## Goals / Non-Goals

**Goals:**

- Guarantee that any backup accepted by `validateAndNormalizeBackup` satisfies every Postgres `CHECK` constraint and foreign key in `public.replace_user_data`, while `localStorage` and cloud row hydration recover safely without crashing.
- Guarantee race-free serialized cloud pushes, safe Realtime handling while local edits are unsynced, and atomic `replace_user_data` retries after failed backup restores.
- Align pain-medication future/archived guards, migraine inline single-note (`endNote`-only) display, timeless journal `00:00` fallback, and backup-restore journal draft preservation with PM decisions.
- Accelerate `npm run check` via Vitest `node`/`jsdom` environment separation and add coverage reporting (`@vitest/coverage-v8`), constraint-enforcing Supabase test doubles, and `fast-check` stateful replay invariants.

**Non-Goals:**

- No new Supabase Postgres tables, columns, or SQL migrations.
- No changes to wire schemas (`habit-tracker-backup` `schemaVersion: 2` or `localStorage` key names).
- No external CI/PR workflow dependencies; all verification stays local-first (`npm run check`, `npm run test:coverage`, `npx openspec validate --all --strict`).

## Decisions

### 1. Serialized Push Loop, Shared-Row Ordering & `replace_error` Phase in `useCloudSync` / `CloudSyncMachine`

- **Decision:** Add a top-level `replace_error` phase to the `CloudSyncMachine` discriminated union (`{ phase: 'replace_error'; epoch: number; targetDataset: CloudDataset; lastSynced: CloudDataset; importStatus: Exclude<LegacyImportStatus, 'offered' | 'importing'>; error: string }`). Allow `START_REPLACE` from `'ready'`, `'replace_error'`, `'hydrate_error'`, or `'import_offered'` (rejecting only when disconnected or already `'replacing'`). On `REPLACE_FAILED`, transition to `'replace_error'` instead of `'ready'` so Realtime notifications are suppressed and `retrySync()` dispatches `START_REPLACE` and re-runs `repository.replaceAll(latestDatasetRef.current)` (`replace_user_data` RPC) rather than falling back to incremental `pushDiff`.
- **Decision:** Replace the cancellable per-render `useEffect` push in `useCloudSync.ts` with a single serialized push runner (`inFlightPushRef`) that snapshots `(base = lastSynced, target = latestDatasetRef.current)` per iteration, awaits `pushDiff`, dispatches `PUSH_SETTLED`, and loops immediately if `error === null && hasChangedSlices(latestDatasetRef.current, machineRef.current.lastSynced)`. Inside `pushDiff`, when both `migraine` and `preferences` changed, run `syncPreferences` and `syncMigraine` sequentially so neither overwrites the other's columns on `public.user_preferences`.
- **Decision:** Guard the debounced Realtime listener so it skips calling `onHydrate` whenever `machineRef.current.phase !== 'ready'`, `inFlightPushRef.current` is active, or `hasChangedSlices(latestDatasetRef.current, machineRef.current.lastSynced)` is true (checking both before `fetchAll()` and again before dispatching `REALTIME_SUCCEEDED`). When Realtime fires while a push is in flight, set a `pendingRealtimeRefreshRef` flag and trigger one clean refetch only after the push queue drains with zero pending local diffs.
- **Alternative considered:** Running `replaceAll` *before* local `applyBackupToStorage` when online. Rejected because the user may restore while temporarily offline; committing locally with `replace_error` + atomic `replace_user_data` retry gives immediate offline usability while still wiping pre-restore cloud rows once connectivity returns.

### 2. Strict Backup Import vs. Permissive Cache/Cloud Hydration & Gregorian `isDateKey`

- **Decision:** Upgrade `isDateKey` in `src/domain/dates.ts` to verify both `/^\d{4}-\d{2}-\d{2}$/` and Gregorian calendar validity (`year`, `month` `1..12`, `day` `1..31`, and `new Date(year, month - 1, day, 12)` round-tripping identical `getFullYear()`, `getMonth() + 1`, and `getDate()`).
- **Decision:** Add a shared category-canonicalization helper in `src/domain/categories.ts` so `backup.ts`, `localStorage.ts`, and `mapRowsToCloudDataset` map every `habit.category` case-insensitively onto its exact canonical string in `categories` (preventing case-sensitive `habits_category_fk` failures).
- **Decision:** In `src/domain/backup.ts`, strictly return `err(...)` for every field exceeding Postgres `CHECK` length limits (`MAX_CATEGORY_NAME_LENGTH`, `MAX_HABIT_NAME_LENGTH`, `MAX_HABIT_NOTE_LENGTH`, `MAX_MOOD_NOTE_LENGTH`, `MAX_STRESS_NOTE_LENGTH`, `MAX_MIGRAINE_NOTE_LENGTH`, `MAX_MEDICATION_NAME_LENGTH`, `MAX_STRENGTH_LABEL_LENGTH`, `MAX_FREQUENCY_LENGTH`, `MAX_INTAKE_NOTE_LENGTH`, `MAX_CODEINE_PLAN_NOTE_LENGTH`, `MAX_JOURNAL_HTML_LENGTH`, `MAX_JOURNAL_PLAIN_TEXT_LENGTH`, `MAX_JOURNAL_TEMPLATE_ID_LENGTH`, plus ID length bounds `<= 128` for habits and `<= 100` for pain medications/intakes), for `shields.count > MAX_SHIELDS`, and for system-habit keys inside `shields.protectedDays`. Guard `createBackupPayload` against `Number.isNaN(exportedAt.getTime())`.
- **Decision:** In `src/storage/*Storage.ts` and `mapRowsToCloudDataset`, keep non-throwing recovery: clamp `shields.count` to `0..8`, filter orphaned and system-habit `protectedDays`, trim `habit.id` / `habit.name` (dropping whitespace-only IDs), truncate over-limit text notes/labels to `MAX_*_LENGTH` (dropping unrecoverable over-limit journal HTML records), deduplicate entry IDs in `moodStorage.ts` and `stressStorage.ts`, and validate `isMoodScore`, `isStressDomain`, `isStressScore`, `isMigraineStatus`, and `isPainScore` when mapping fetched cloud rows.
- **Alternative considered:** Clamping on backup import too. Rejected per PM sign-off (#1): silent truncation during explicit restore hides data loss, whereas cache reads must remain resilient against manual edits or partial browser corruption.

### 3. Direct Domain Guard Hardening

- **Decision:** Enforce domain invariants inside mutators instead of relying solely on UI checks:
  - `addHabit` and `updateHabit` (`src/domain/schedule.ts`): validate via `validateHabitInput` (enforcing `targetPerDay >= 1` even on system habits; returning `state` unchanged on invalid input while keeping existing synchronous signatures compatible with hooks/callers).
  - `toggleHabitSlot` (`src/domain/schedule.ts`): require `isHabitScheduledOnDate(habit, date, state.overrides)` and accept an optional `today?: DateKey` parameter that blocks `date > today` when supplied (wired through `useHabitTracker`).
  - `skipOccurrence` (`src/domain/schedule.ts`): accept an optional `today?: DateKey` parameter (wired through `useHabitTracker`); when `useShield` is `true`, reject if `today && date > today`, or if evaluating streaks through `today ?? date` shows `shields.count < 1` or `streaks[habitId] < 1`.
  - `removeAddedOccurrence` (`src/domain/schedule.ts`): guard strictly on `state.overrides[key]?.kind === 'bonus'` (instead of `isAddOverride`), so `'moved-in'` occurrences and their transferred completions cannot be destroyed by calling `removeAddedOccurrence`.
  - `validateResumeDate` (`src/domain/lifecycle.ts`): reject non-empty `resumeOn` values failing `isDateKey(trimmed)`.
  - `ensureMoodHabit` / `ensureMigraineHabit`: strip both `isSkipOverride` and `isAddOverride` entries and any system-habit keys in `shields.protectedDays`.
  - `journal.ts` (`addJournalEntry`, `updateJournalEntry`) and `painMedications.ts` (`archivePainMedicationInCatalog`, `restorePainMedicationInCatalog`): check `Number.isNaN(now.getTime())` before calling `now.toISOString()`.
  - `createMedicationIntakeRecord` (`src/domain/painMedications.ts`): reject when `Boolean(medication.archivedAt)`.

### 4. Tracker UI & Journal Behavior Alignment

- **Decision (`PainMedicationSection.tsx`):** Compute `const isFuture = date > today`. When `isFuture` is true, hide the quick-log `<form>` and render a clear notice (`data-testid="pain-medication-future-notice"`) matching `MigraineSection`, `MoodSection`, and `StressSection`.
- **Decision (`MigraineSection.tsx`):** Replace `latestNoteEntryId` with a wall-clock note candidate selector returning `{ entryId: string; kind: 'onset' | 'end' } | null`. For each entry on `date`, score onset `note` at `(entry.date, entry.startTime, entry.createdAt)` and `endNote` at `(entry.endDate ?? entry.date, entry.endTime, entry.updatedAt || entry.createdAt)`. Render only the single winning note inline (`entry.note` if `kind === 'onset'`, or `End note: {entry.endNote}` if `kind === 'end'`). Since `(endDate, endTime) >= (date, startTime)`, a resolved episode with both notes always displays only `endNote` inline, while both notes remain editable in the inline editor and visible newest-first in `JournalSection`. Update the two legacy dual-note card assertions in `MigraineSection.test.tsx` and `AppTrackers.test.tsx` accordingly.
- **Decision (`journal.ts` & `JournalSection.tsx`):** In `localDateTimeToIso`, set `base.setHours(0, 0, 0, 0)` when `timeKey` is absent/invalid so timeless legacy notes normalize to `00:00` local start-of-day. In `JournalSection.tsx`, clear an active `rowAction` (`status: 'editing'`) if its `entryId` no longer exists in `savedEntriesById` after a backup restore, while `useJournalDrafts` and `backupStorage` keep `JOURNAL_DRAFT_STORAGE_KEY` untouched so `newEntry` and unmatched `edits` drafts remain recoverable.

### 5. Test Runner Split, Coverage Gate, Constraint-Aware Cloud Mock & `fast-check` Replay

- **Decision:** Configure Vitest `test.environmentMatchGlobs` (or Vitest 3 `projects` / `workspace` config) in `vite.config.ts` so pure `.test.ts` suites run in `node` while `*.test.tsx` and DOM-parser suites (`journal.test.ts`, `backup.test.ts`, `journalStorage.test.ts`, `journalDraftStorage.test.ts`, `backupStorage.test.ts`, `cloudRepository.test.ts`, `dataIntegrity.test.ts`) run in `jsdom` (or use `@vitest-environment jsdom` file directives where `DOMParser` is needed). Install `@vitest/coverage-v8` with `"test:coverage": "vitest run --coverage"` enforcing `lines: 90` / `branches: 85` on `src/domain/**` and `src/storage/**`, keeping default `npm run check` fast.
- **Decision:** Add `createControlledCloudRepository()` and `createConstraintMockSupabaseClient()` to `src/test/helpers.ts`:
  - `createControlledCloudRepository()` exposes manual deferred promise resolution/rejection per slice and an in-memory multi-table store to deterministically test `T0 -> T1 -> T2` push races, out-of-order completion, Realtime during `syncing`/`error`/`replace_error`, and `retrySync` re-running `replaceAll`.
  - `createConstraintMockSupabaseClient()` enforces `.eq('user_id', userId)` tenant isolation (tested with two users `u1` and `u2`), `habits_category_fk` (case-sensitive) and `habit_categories_user_lower_name_idx` (case-insensitive), child habit FKs, shared `user_preferences` upsert semantics, and Postgres `CHECK` length/range limits.
- **Decision:** Add a seeded `fast-check` stateful command-replay suite to `src/dataIntegrity.test.ts` (`numRuns: 100`, deterministic seed option, `< 300ms`) verifying shield bounds (`0..8`), system-habit immutability, `deepFreeze` non-destructive historical preservation across target/extra-slot/bonus/note edits, and backup/storage codec fixed points.

## Invariant Ownership & Migration

| Invariant | Domain / Storage Owner | Hooks / UI Owner | Postgres / Migration Owner |
| :--- | :--- | :--- | :--- |
| Valid Gregorian `YYYY-MM-DD` date keys | `isDateKey` (`src/domain/dates.ts`), strict reject in `backup.ts`, drop in `*Storage.ts` | Input `min`/`max` & validation alerts | Postgres `date` columns (existing) |
| String length & tablet bounds (`MAX_*_LENGTH`, `1..50`) | Domain validators (`schedule.ts`, `categories.ts`, `mood.ts`, `stress.ts`, `migraine.ts`, `painMedications.ts`, `journal.ts`), strict reject in `backup.ts`, clamp/drop in `*Storage.ts` | Inline form errors | Existing `CHECK` constraints verified by `architecture.test.ts` |
| Shield bounds (`0..8`) & earn-only system habits | `streaks.ts`, `ensureMoodHabit`/`ensureMigraineHabit`, strict reject in `backup.ts`, clamp/filter in `localStorage.ts` & `cloudRepository.ts` | `useHabitTracker` reconciliation | `habit_shields.count between 0 and 8` (existing) |
| Category FK case parity (`habits.category` -> `habit_categories.name`) | `canonicalizeCategories` used in `backup.ts`, `localStorage.ts`, `cloudRepository.ts` | `CategoryPicker` / `useHabitTracker` | `habits_category_fk` & `habit_categories_user_lower_name_idx` (existing) |
| Unique record IDs across all stores | Strict reject in `backup.ts`; `seenIds` deduplication in `localStorage.ts`, `moodStorage.ts`, `stressStorage.ts`, `migraine.ts`, `journalStorage.ts` | Hook action generators | Composite primary keys `(user_id, id)` (existing) |
| Serialized cloud writes, Realtime dirty guard & atomic replace retry | `cloudRepository.ts` row sanitization & `replace_user_data` RPC call | `cloudSyncMachine.ts` (`replace_error` phase) & `useCloudSync.ts` (serialized push loop + dirty-state Realtime guard) | `public.replace_user_data(jsonb)` transactional RPC & RLS `(select auth.uid()) = user_id` (existing) |
| Archived medication & future-date intake blocking | `createMedicationIntakeRecord` (`painMedications.ts`) | `PainMedicationSection.tsx` (`isFuture` guard) | `medication_intakes` schema (no DDL change needed) |
| Single latest inline migraine note (`endNote` only when both exist) | `MigraineEntry` onset `note` + `endNote` persistence | `MigraineSection.tsx` wall-clock note selector | `migraine_entries_consistency_chk` (existing) |
| `00:00` local start-of-day fallback for timeless legacy journal notes | `localDateTimeToIso` (`journal.ts`) | `JournalSection.tsx` feed display | N/A (client-side feed normalization) |
| Preserved local-only journal drafts across backup restore | `LOCAL_ONLY_CACHE_KEYS` excluded in `backupStorage.ts` | `useJournalDrafts.ts` & `JournalSection.tsx` orphaned-draft recovery | Excluded from Postgres by design |

**Migration impact:** Zero new SQL migrations are required; all database constraints and `public.replace_user_data` already exist in `supabase/migrations/`.

## Risks / Trade-offs

- **Existing tests passing invalid inputs directly to `addHabit`/`updateHabit`/`toggleHabitSlot`/`skipOccurrence` or expecting dual inline migraine notes** → Update the two legacy migraine inline-note assertions (`MigraineSection.test.tsx`, `AppTrackers.test.tsx`) to verify `endNote`-only inline display while asserting onset `note` persistence in the inline editor and Journal feed; audit any habit tests that construct out-of-range states directly.
- **`jsdom` vs. `node` environment split breaking tests that implicitly rely on `DOMParser` or `window`** → Restrict `node` environment strictly to pure tests (or mark DOMParser suites explicitly) and verify the full 48+ file suite with `npm run check`.
- **Stricter backup validation rejecting hand-edited backups with `shields.count > 8` or over-limit notes** → Matches PM sign-off (#1) and prevents silent truncation or mid-RPC Postgres failure; descriptive error messages explain the exact failing field and limit.
- **`fast-check` runtime impacting `npm run check` speed** → Cap `numRuns` to `100` (with a fixed `seed` option on CI/repro) so the property suite finishes in `< 300ms` while Vitest `node` splitting delivers a net ~15–20s speedup.

## Migration Plan

1. Implement tooling and P0/P1/P2 fixes locally in ordered tasks (`tasks.md`).
2. Run `npx openspec validate --all --strict`, `npm run test:coverage`, and `npm run check`.
3. No remote Supabase migration push (`npx supabase db push`) is required because Postgres schema is unchanged. Rollback is a standard single-commit `git revert`.
