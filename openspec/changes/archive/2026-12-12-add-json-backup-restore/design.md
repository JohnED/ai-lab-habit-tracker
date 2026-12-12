# Design

## Context

See [proposal.md](./proposal.md) for motivation and [specs/data-backup-restore/spec.md](./specs/data-backup-restore/spec.md) for behavioral requirements.

All persisted browser data is currently routed through five key constants in `src/storage/preferences.ts`:

| Storage Key | Owning Module & Hook | Persisted Shape |
| --- | --- | --- |
| `habit-tracker:v1` (`STORAGE_KEY`) | `src/storage/localStorage.ts` / `useHabitTracker` | `TrackerState` (`version: 1`, `habits`, `categories`, `overrides`, `completions`, `shields`) |
| `habit-tracker:mood:v1` (`MOOD_STORAGE_KEY`) | `src/storage/moodStorage.ts` / `useMoodTracker` | `MoodState` (`version: 1`, `entries`) |
| `habit-tracker:migraine:v1` (`MIGRAINE_STORAGE_KEY`) | `src/storage/migraineStorage.ts` / `useMigraineTracker` | `MigraineState` (`version: 1`, `entries`, `medications`) |
| `habit-tracker:theme` (`THEME_STORAGE_KEY`) | `src/storage/preferences.ts` / `useTheme` | `'light' | 'dark'` (absent when deferring to OS `prefers-color-scheme`) |
| `habit-tracker:group-by-category` (`GROUP_BY_CATEGORY_KEY`) | `src/storage/preferences.ts` / `useBooleanPreference` | `'true' | 'false'` (absent defaults to `false`) |

### Spec-to-Code Cross-Check

Cross-checking all 13 baseline specs in `openspec/specs/` against `src/` shows **no blocking spec-to-code drift**, with two minor alignment points factored into this design:

1. `openspec/specs/habit-tracking/spec.md` and `openspec/specs/habit-lifecycle/spec.md` reference `Mood Habit` as an example of built-in system habits, while `src/` generalizes `SystemHabitKind` to `'mood' | 'migraine'` (`Log Mood` and `Log Migraine`). Post-restore hydration in `useHabitTracker` therefore runs `prepareTrackerState` against both restored `moodState` and `migraineState` before `reconcileShields`.
2. `StorageLike` in `src/storage/preferences.ts` currently defines `Pick<Storage, 'getItem' | 'setItem'>` without `removeItem`. Restoring a backup where `preferences.theme` is `null` (no explicit user override) needs to clear any pre-existing `habit-tracker:theme` key so OS theme detection resumes accurately. Adding an optional `removeItem?: (key: string) => void` method on `StorageLike` (and a matching `removePreference` helper + `memoryStorage.removeItem` in `src/test/helpers.ts`) preserves backwards compatibility with existing `{ getItem, setItem }` test doubles.

## Goals / Non-Goals

**Goals:**

- Export a single portable, human-readable JSON backup file containing schema version metadata, ISO-8601 export timestamp, and every persisted tracker, mood, migraine/Sumatriptan, and preference record.
- Validate imported JSON strictly (structure, schema version, timestamps, record invariants, and referential keys) before offering overwrite confirmation or modifying storage, returning `Result<T>` on every fallible boundary.
- Accept legacy or partial `v1` payloads via deterministic, idempotent migration/defaults without losing or retroactively mutating historical completion counts, prior daily targets, schedule overrides, Shields, or timestamped entries.
- Apply confirmed restores atomically across all five storage keys with rollback on storage write failure and immediate live React state refresh without requiring a hard page reload.
- Keep all storage operations behind `src/storage/` and hooks, and ensure every modal form control satisfies `form-accessibility` (`unique id`, `name`, and explicit `<label htmlFor>`).

**Non-Goals:**

- Strictly client-side React + browser `localStorage`; no backend server, hosted database integration, cloud sync, authentication, or external API calls.
- No unrelated feature additions or visual redesign outside the backup/restore header trigger, confirmation modal, and supporting tests.
- No selective/partial-merge restore UI (imports are full validated snapshot restores after explicit overwrite confirmation).

## Decisions

### 1. Versioned Backup Envelope and Pure Domain Validator (`src/domain/backup.ts`)

- **Choice:** Create a pure domain module `src/domain/backup.ts` (re-exported via `src/domain/habits.ts`) defining:
  - `BACKUP_FORMAT = 'habit-tracker-backup'` and `BACKUP_SCHEMA_VERSION = 1`.
  - `HabitTrackerBackupV1`:
    ```ts
    export interface BackupPreferencesSnapshot {
      theme: ThemePreference | null; // 'light' | 'dark' | null
      groupByCategory: boolean;
    }

    export interface HabitTrackerBackupV1 {
      format: 'habit-tracker-backup';
      schemaVersion: 1;
      exportedAt: string; // ISO-8601 timestamp
      data: {
        tracker: TrackerState;
        mood: MoodState;
        migraine: MigraineState;
        preferences: BackupPreferencesSnapshot;
      };
    }

    export interface NormalizedBackupData {
      schemaVersion: 1;
      sourceFormat: 'backup-v1' | 'legacy-tracker-v1';
      exportedAt: string | null;
      tracker: TrackerState;
      mood: MoodState;
      migraine: MigraineState;
      preferences: BackupPreferencesSnapshot;
    }

    export interface BackupSummary {
      sourceFormat: 'backup-v1' | 'legacy-tracker-v1';
      exportedAt: string | null;
      habitCount: number;
      completionDayCount: number;
      moodEntryCount: number;
      migraineEntryCount: number;
      medicationEntryCount: number;
    }
    ```
  - Pure functions `createBackupPayload`, `summarizeBackup`, `validateAndNormalizeBackup(raw: unknown): Result<NormalizedBackupData>`, and `parseBackupJson(jsonText: string): Result<NormalizedBackupData>`.
- **Rationale:** Keeping validation, schema checks, and deterministic migration in `src/domain/backup.ts` ensures zero DOM/storage coupling, keeps `Result<T>` error messages centralized, and keeps the portable snapshot format independent of `localStorage` so a future IndexedDB or hosted database adapter can reuse it verbatim.
- **Alternative considered:** Embedding validation directly inside `BackupModal` or reusing permissive `parseTrackerState` alone. Rejected because components should not duplicate domain validation rules, and permissive boot-time sanitizers silently drop corrupted records instead of rejecting a damaged import file.

### 2. Strict Pre-Import Integrity Validation vs. Permissive Boot-Time Load

- **Choice:** Keep existing boot-time loaders (`loadTrackerState`, `loadMoodState`, `loadMigraineState`) permissive so corrupted browser storage never crashes startup, while `validateAndNormalizeBackup` enforces strict validation for user-supplied import payloads:
  - Reject malformed JSON, non-object roots, unrecognized shapes, missing/invalid `exportedAt` on `habit-tracker-backup` envelopes, and unsupported `schemaVersion` values (any value other than integer `1`).
  - Reject invalid individual records inside `tracker.habits` (missing/empty `id` or `name`, duplicate habit IDs, invalid `targetPerDay < 1`, empty/out-of-range `weekdays`, invalid `createdAt` date key, invalid `inactivePeriods` or `targetHistory` entries), invalid `overrides` / `completions` / `shields.protectedDays` keys (missing `:YYYY-MM-DD` date key or referencing an unknown `habitId`), non-boolean completion slot entries, invalid `shields.count` (negative or non-finite), invalid `mood.entries` (duplicate IDs, invalid `score` outside `1..10`, invalid ISO timestamp, invalid `date`/`dayOfWeek`/`hourOfDay`), invalid `migraine.entries` or `migraine.medications` (violating conditional status/pain/note/timeframe/dose rules or duplicate IDs), and invalid `preferences` types (`theme` outside `'light' | 'dark' | null | undefined`, non-boolean `groupByCategory`).
- **Rationale:** Silently dropping a corrupted habit or mood record during an explicit overwrite restore would cause silent data loss. Returning `err(message)` before confirmation keeps the user's current browser state completely intact.
- **Alternative considered:** Auto-dropping bad items on import with a warning. Rejected because failing fast on corrupted payloads guarantees integrity and gives clear actionable feedback.

### 3. Isolated Storage Boundary and Atomic 5-Key Restore with Rollback (`src/storage/backupStorage.ts`)

- **Choice:**
  - Extend `StorageLike` in `src/storage/preferences.ts` with `removeItem?: (key: string) => void` and export `removePreference(key, storage)`. Update `memoryStorage` in `src/test/helpers.ts` to implement `removeItem`.
  - Create `src/storage/backupStorage.ts` owning:
    - `buildBackupPayload(storage?, now?)`: reads the 5 persisted keys (`loadTrackerState`, `loadMoodState`, `loadMigraineState`, raw `THEME_STORAGE_KEY` -> `'light' | 'dark' | null`, raw `GROUP_BY_CATEGORY_KEY` -> `boolean`) and returns `HabitTrackerBackupV1`.
    - `serializeBackup(payload)`: returns deterministic pretty-printed JSON (`JSON.stringify(payload, null, 2)`).
    - `formatBackupFilename(dateKey)`: returns `habit-tracker-backup-${dateKey}.json` using local `YYYY-MM-DD` dates (`getTodayKey()`).
    - `applyBackupToStorage(data: NormalizedBackupData, storage?): Result<NormalizedBackupData>`: captures a pre-write snapshot of the raw string (`string | null`) for all 5 keys, writes `tracker`, `mood`, `migraine`, `groupByCategory`, and `theme` (`removePreference(THEME_STORAGE_KEY)` when `theme === null`), and if any write returns `false` (for example `QuotaExceededError` or disabled storage), restores all 5 keys from the pre-write snapshot and returns `err('Unable to save restored backup to browser storage.')`.
- **Rationale:** Guarantees all-or-nothing persistence across the five keys without half-written state and keeps every `localStorage` read/write/remove isolated in `src/storage/`.
- **Alternative considered:** Writing keys sequentially inside React `useEffect` hooks after mutating state. Rejected because a quota failure on key 3 of 5 would leave React state and `localStorage` out of sync and partially overwritten.

### 4. Coordinated Hook State Hydration (`src/hooks/useBackupRestore.ts`)

- **Choice:**
  - Add referentially stable replacement/setter methods to existing hooks:
    - `useHabitTracker`: `replaceTrackerState(next: TrackerState)` (updates `stateRef` and state through `prepareTrackerState`).
    - `useMoodTracker`: `replaceMoodState(next: MoodState)`.
    - `useMigraineTracker`: `replaceMigraineState(next: MigraineState)`.
    - `useTheme`: `setThemePreference(theme: Theme | null)` (when `null`, removes explicit override and resolves OS preference for `document.documentElement.dataset.theme`; when `'light' | 'dark'`, applies and persists it).
    - `useBooleanPreference`: return `[value, toggle, setValue]` (backwards-compatible tuple extension).
  - Create `src/hooks/useBackupRestore.ts` coordinating:
    - `exportBackup(): Result<{ filename: string; json: string; payload: HabitTrackerBackupV1 }>`
    - `stageImport(jsonText: string, fileName?: string): Result<PendingBackupImport>` (validates via `parseBackupJson` and stages `NormalizedBackupData` + `BackupSummary` for confirmation without modifying storage)
    - `confirmImport(): Result<NormalizedBackupData>` (calls `applyBackupToStorage`; only on `ok` hydrates `mood`, `migraine`, `tracker`, `theme`, and `groupByCategory` hooks)
    - `cancelImport(): void` (clears staged import without touching storage)
- **Rationale:** Immediately reflects restored data across the board, heatmaps, mood/migraine trend strips, theme, and grouping toggle without requiring `window.location.reload()`, while remaining cleanly testable in Vitest + React Testing Library.

### 5. Accessible Header Entry Point and Confirmation Modal (`DateNav` + `BackupModal`)

- **Choice:**
  - Add a compact `Backup` ghost button (`composes: btnGhost`) to `DateNav`'s `.headerActions` alongside the theme toggle and `+ New Habit` button.
  - Create `src/components/BackupModal.tsx` and `src/components/BackupModal.module.css` using tokens from `src/styles/tokens.css` and button primitives from `src/styles/shared.module.css`:
    - `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, Escape-key and backdrop dismissal (matching `HabitFormModal`).
    - **Export panel:** concise summary of included datasets + `Export JSON Backup` button triggering client-side `Blob` / `URL.createObjectURL` download with immediate `URL.revokeObjectURL` cleanup.
    - **Import panel:** explicit `<label htmlFor={fileInputId}>Backup JSON file</label>` paired with `<input id={fileInputId} name="backup-file" type="file" accept="application/json,.json" />` (unique `useId()`-derived `id`, descriptive `name`, visible label matching `form-accessibility`).
    - **Overwrite confirmation panel (`role="alertdialog"`, `aria-label="Confirm restore backup"`):** displayed only after a selected file passes validation; summarizes the staged backup (`habitCount`, `completionDayCount`, `moodEntryCount`, `migraineEntryCount`, `medicationEntryCount`, and `exportedAt` if present), explicitly warns that confirming overwrites current browser data, and offers `Cancel` and `Confirm restore` (`btnDanger`).
    - **Non-crashing feedback:** inline `role="alert"` error banner for invalid/corrupted JSON, unreadable files, or storage write failures, and `role="status"` confirmation banner on successful export or restore; file input resets after selection so users can retry selecting a corrected file with the same name.

## Schema Versioning, Default Fallbacks, and Idempotent Migration

- **Envelope schema version:** `BACKUP_SCHEMA_VERSION = 1` (`format: "habit-tracker-backup"`).
- **Inner dataset versions:** `tracker.version = 1`, `mood.version = 1`, `migraine.version = 1`.
- **Supported legacy input:** A raw `TrackerState` JSON object (`version: 1` with `habits`, `overrides`, `completions`, and no `format` field) is recognized as `sourceFormat: 'legacy-tracker-v1'` and upgraded deterministically into `NormalizedBackupData`.
- **Deterministic default fallbacks (applied only for omitted/legacy optional fields; invalid non-empty values are rejected):**
  - Omitted `tracker.categories` -> populated with `DEFAULT_CATEGORIES` plus any unique categories referenced by `tracker.habits` (preserving case-insensitive uniqueness).
  - Omitted `tracker.shields` -> `{ count: 0, protectedDays: {} }` (`count` clamped to `0..MAX_SHIELDS` when finite and `>= 0`).
  - Omitted habit `category`, `note`, `inactivePeriods`, `targetHistory` -> left `undefined`; omitted `systemKind` on `id === MOOD_HABIT_ID` / `MIGRAINE_HABIT_ID` -> resolved to `'mood'` / `'migraine'`.
  - Omitted `data.mood` -> `createEmptyMoodState()` (`{ version: 1, entries: [] }`).
  - Omitted `data.migraine` -> `createEmptyMigraineState()` (`{ version: 1, entries: [], medications: [] }`).
  - Omitted `data.preferences` (or omitted individual preference fields) -> `{ theme: null, groupByCategory: false }`.
- **Idempotency & historical preservation:**
  - Running `validateAndNormalizeBackup` repeatedly on its own output or on re-exported backups yields deeply equal `NormalizedBackupData`.
  - Historical `completions`, `targetHistory`, `inactivePeriods`, `overrides`, `shields.protectedDays`, mood timestamps/notes, and migraine/Sumatriptan timestamps/notes are preserved verbatim without retroactive recalculation or mutation.

## Risks / Trade-offs

- **Risk: Overwriting live data with an older or unexpected backup** -> Mitigation: Require explicit confirmation via `role="alertdialog"` displaying exact record counts and backup timestamp before writing any storage key, and support instant cancellation with zero mutations.
- **Risk: Partial multi-key write failure (e.g., browser storage quota exceeded mid-restore)** -> Mitigation: Snapshot all 5 raw storage keys in `applyBackupToStorage` prior to writing and roll back every key if any write fails, leaving both `localStorage` and React state unchanged.
- **Risk: React hook `useEffect` persistence writing stale state right after restore** -> Mitigation: Persist atomically via `applyBackupToStorage` first, then hydrate all five hooks in the same event turn (`replaceMoodState`, `replaceMigraineState`, `replaceTrackerState`, `setThemePreference`, `setGrouped`) so `stateRef` and state match storage immediately and subsequent `useEffect` runs are no-ops/consistent.
- **Risk: Built-in system habits (`Log Mood`, `Log Migraine`) missing in legacy `v1` backups** -> Mitigation: `useHabitTracker`'s `prepareTrackerState` deterministically ensures and synchronizes both built-in habits against the restored `moodState` and `migraineState` without altering any user habit's historical records.

## Migration Plan

No automatic boot-time storage migration is required because all five existing `localStorage` keys and schemas remain unchanged. Introducing `src/domain/backup.ts`, `src/storage/backupStorage.ts`, `src/hooks/useBackupRestore.ts`, and `BackupModal` is purely additive; rollback simply removes the backup UI trigger and supporting modules with zero impact on persisted browser data.
