# Proposal

## Why

A read-only coverage and negative-testing audit revealed five high-risk gaps that can cause data resurrection, restore split-brain, or spec drift in production: unserialized cloud push diffs that lose deletions or let Realtime overwrite dirty local state, backup validation gaps against Postgres `CHECK` and foreign-key constraints, pain-medication future-date and archived-catalog logging drift, migraine inline note ordering and timeless journal timestamp drift, and missing negative/property/coverage test coverage. Fixing these behaviors alongside a hardened test harness prevents silent data loss and locks every cross-layer invariant into `npm run check`.

## What Changes

- **Test runner & coverage tooling:** Split Vitest into `node` (pure domain, storage, state-machine, and contract suites) and `jsdom` (React component, hook, and DOM-parser suites) environments, install `@vitest/coverage-v8` with an `npm run test:coverage` command and coverage thresholds on `src/domain/**` and `src/storage/**`, and install `fast-check` for stateful action-replay invariant tests.
- **Cloud sync serialization & atomic replace retry:** Serialize incremental `pushDiff` runs in `useCloudSync` so rapid edits and add-then-delete sequences (`T0 -> T1 -> T2`) never race or resurrect deleted rows, serialize shared `user_preferences` writes across `syncPreferences` and `syncMigraine`, guard Realtime refetches against clobbering in-flight or errored local edits, and add a dedicated `replace_error` phase in `CloudSyncMachine` so `retrySync()` re-runs `replace_user_data` RPC after a failed backup restore.
- **Strict backup validation vs. permissive cache/cloud hydration:** Enforce real Gregorian calendar validation in `isDateKey`, strictly reject over-bound fields (`MAX_*_LENGTH`, `shields.count > 8`, system-habit `protectedDays`/`extraTargets`, invalid v2 `catalog`/`intakes`/`codeineAlert` items) during JSON backup import, canonicalize case-variant `habit.category` values to match `categories` (`habits_category_fk`), and sanitize/clamp/deduplicate gracefully on `localStorage` cache reads and `mapRowsToCloudDataset` cloud hydration.
- **Journal drafts across backup restore:** Preserve local-only unsaved journal drafts (`JOURNAL_DRAFT_STORAGE_KEY`) across confirmed backup restores (keeping `newEntry` drafts and surfacing unmatched `edits` as deleted-entry drafts without silent loss) while verifying atomic 7-key overwrite and rollback across all `MANAGED_BACKUP_KEYS`.
- **Direct domain guards & tracker spec alignment:** Validate inputs inside `addHabit`/`updateHabit`, guard `toggleHabitSlot` against future/unscheduled dates, guard `skipOccurrence` against invalid Shield usage, restrict `removeAddedOccurrence` strictly to `'bonus'` overrides so `'moved-in'` completions are never orphaned, guard `NaN` `Date` objects, reject archived catalog items in `logMedicationIntake` and hide the quick-log form in `PainMedicationSection` on future dates (`date > today`), select `MigraineSection` inline last note by episode wall-clock time showing only `endNote` when both `note` and `endNote` exist on the latest resolved episode, and fix `localDateTimeToIso` timeless fallback to `00:00` local start-of-day.
- **Negative, boundary, and property test suites:** Add complete v2 backup negative tests, 7-key rollback failure injection, pain-medication safety/streak/snooze/overlap boundary tables, a constraint-enforcing Supabase mock verifying `.eq('user_id', userId)`, foreign keys, and `CHECK` constraints, `fast-check` command-replay and `deepFreeze` historical-preservation invariants in `src/dataIntegrity.test.ts`, inline last-note tests across Mood/Stress/Migraine, and leaf test suites for `preferences.ts`, `supabaseClient.ts`, and `useDialogFocus.ts`.

## Capabilities

### New Capabilities

<!-- None: all behavioral refinements belong to existing capabilities. -->

### Modified Capabilities

- `data-backup-restore`: Tighten pre-restore validation to reject impossible calendar dates, Postgres `CHECK` length overflows, `shields.count > 8`, and system-habit `protectedDays`; canonicalize case-variant habit categories; preserve local-only unsaved journal drafts across 7-key restores; and retain pending atomic `replace_user_data` retry when cloud restore fails.
- `cloud-auth-sync`: Serialize incremental cloud pushes to prevent delete-then-replay resurrection and out-of-order overwrites, prevent Realtime events from overwriting dirty/in-flight/pending-replace local state, and sanitize fetched cloud rows at the repository boundary.
- `pain-medication-tracking`: Reject logging new intakes for archived catalog items at the domain boundary and hide the quick-log form with a future-date notice when viewing future dates (`date > today`).
- `migraine-tracking`: Clarify inline card note display so wall-clock episode time determines the latest note of the selected day and resolved episodes with both an onset note and an `endNote` display only the `endNote` inline while preserving both notes for editing and the bottom Journal feed.
- `unified-journal`: Clarify that legacy tracker notes lacking an explicit time normalize to `00:00` local start-of-day so same-day morning entries sort newer.

## Spec Conflicts & Superseded Behavior

- **Migraine resolved-episode inline card display:** `openspec/specs/migraine-tracking/spec.md` previously stated under `Episode Timeframe Order and Additional Optional End Note` that a resolved episode "stores and displays the End Note separately while keeping the onset note intact", which conflicted with `Inline Migraine Note Display Shows Only the Last Note of the Selected Day` when an episode carried both notes. Per PM sign-off, this change explicitly updates both requirements so both notes remain persisted, editable in the inline editor, and visible newest-first in the bottom Journal section, while the Migraine card face renders only the single latest note of the selected day (`endNote` only when the winning resolved episode has both `note` and `endNote`).
- **Backup import over-bound clamping/truncation:** `src/domain/backup.ts` previously clamped `shields.count > 8` and `.slice()`-truncated `defaultFrequency`, `MedicationIntake.note`, `codeineAlert.prescriberPlanNote`, and `JournalEntry.templateId` while ignoring length limits on habits, categories, mood, stress, migraine, and journal bodies. Per PM sign-off, backup import now strictly rejects any over-bound or calendar-invalid record before restore confirmation, while `localStorage` cache reads retain permissive clamping, truncation, and ID deduplication.
- **No conflicts with archived changes:** Checked active `openspec/specs/` and recent archived change names; no duplicate change name or conflicting active requirement exists.

## Data Compatibility & Migration Impact

- **No SQL schema migration required:** Existing Supabase Postgres tables, RLS policies, `CHECK` constraints, foreign keys (`habits_category_fk`), and the transactional `public.replace_user_data(jsonb)` RPC remain unchanged.
- **Backwards-compatible wire formats:** `habit-tracker-backup` `schemaVersion: 2`, legacy `schemaVersion: 1` backups, legacy raw `TrackerState` v1 payloads, and all 7 `localStorage` cache keys keep identical wire formats and hydrate idempotently.
- **Compatibility behavior:** Valid historical backups and cached payloads load identically; corrupted backup files that previously passed client validation only to fail mid-RPC in `replace_user_data` now fail fast before overwriting local storage.

## Impact

- **Domain (`src/domain/`):** `dates.ts`, `backup.ts`, `schedule.ts`, `lifecycle.ts`, `moodHabit.ts`, `migraineHabit.ts`, `painMedications.ts`, `journal.ts`, `mood.ts`, `stress.ts`.
- **Storage (`src/storage/`):** `localStorage.ts`, `moodStorage.ts`, `stressStorage.ts`, `migraineStorage.ts`, `journalStorage.ts`, `backupStorage.ts`, `cloudRepository.ts`, `preferences.ts`, `supabaseClient.ts`.
- **Hooks & Components (`src/hooks/`, `src/components/`, `src/App.tsx`):** `cloudSyncMachine.ts`, `useCloudSync.ts`, `PainMedicationSection.tsx`, `MigraineSection.tsx`, `JournalSection.tsx`, `App.tsx`.
- **Tests & Tooling (`package.json`, `vite.config.ts`, `src/test/helpers.ts`, `src/**/*.test.ts*`):** Dev dependencies `@vitest/coverage-v8` and `fast-check`, Vitest `node`/`jsdom` project config, and expanded unit, integration, and property test suites.
