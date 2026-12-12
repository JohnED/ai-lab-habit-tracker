# Proposal

## Why

All habit tracker data currently resides exclusively in single-browser `localStorage` across five keys (`habit-tracker:v1`, `habit-tracker:mood:v1`, `habit-tracker:migraine:v1`, `habit-tracker:theme`, and `habit-tracker:group-by-category`). Users have no way to back up their historical progress against accidental browser storage clears or transfer their data to another browser or device without introducing a backend service.

## What Changes

- **Structured JSON backup export:** Export all persisted application data—habits (including custom categories, notes, target history, inactive pause/end periods, card ordering, and built-in system habits), daily completion logs, per-date schedule overrides (moves, bonus occurrences, user skips with Shield flags), the central Shield ledger, user preferences (`theme` and `groupByCategory`), mood entries with timestamped notes, and migraine and Sumatriptan medication entries—into a downloadable UTF-8 JSON file containing format metadata (`format: "habit-tracker-backup"`), integer schema version (`schemaVersion: 1`), and an ISO-8601 export timestamp (`exportedAt`).
- **Validated, backwards-compatible JSON import/restore:** Validate any selected JSON backup file for well-formed JSON, supported schema version, valid timestamps, and record-level structural and referential integrity before prompting to overwrite or modifying any storage key. Support deterministic, idempotent migration and safe defaults for legacy or partial `v1` payloads without losing or corrupting historical records.
- **Explicit overwrite confirmation and resilient feedback:** Require explicit user confirmation summarizing the staged backup before overwriting existing persisted browser data, support cancellation with zero side effects, apply confirmed restores atomically with rollback on write failure, immediately refresh live React state without requiring a page reload, and surface malformed/corrupted payloads or storage errors cleanly through `Result<T>` and non-crashing UI feedback.
- **Clean storage and hook architecture:** Route all backup serialization, parsing, and persistence through `src/storage/` and hooks (`useBackupRestore` plus hook state hydration callbacks) with zero direct `localStorage` access in UI components.
- **Non-Goals:**
  - Keep everything strictly client-side in React + browser `localStorage`; do not introduce a backend server, cloud sync service, user authentication, or external APIs.
  - Do not add unrelated features or visual redesign changes outside backup/restore and its required accessible header trigger, modal controls, and tests.

## Capabilities

### New Capabilities

- `data-backup-restore`: Client-side JSON backup export and validated, confirmed, backwards-compatible import/restore across all persisted habit tracker, mood, migraine/medication, and preference data.

### Modified Capabilities

<!-- None: no existing baseline requirements are modified or retired. -->

## Spec Conflicts & Superseded Behavior

An audit of all 13 baseline specs in `openspec/specs/` (`form-accessibility`, `habit-board-layout`, `habit-card-category-and-grouping`, `habit-card-reordering`, `habit-categories`, `habit-lifecycle`, `habit-notes`, `habit-tracking`, `migraine-habit`, `migraine-tracking`, `mood-habit`, `mood-tracking`, `theme-mode`) and `openspec/changes/archive/` found **no conflicting requirements and no superseded behavior** to modify or retire:

- Existing `Single-browser persistence` (`habit-tracking`), `Heatmap-Ready Timestamp Storage and Client-Side Persistence` (`mood-tracking`), `Client-Side Persistence and Accessible Form Controls` (`migraine-tracking`), and persisted preference specs (`theme-mode`, `habit-card-category-and-grouping`) remain active and are directly complemented by user-initiated backup/restore.
- All new backup modal form controls will satisfy `form-accessibility` (unique non-empty `id`, descriptive `name`, and explicit `<label htmlFor>`).

## Data Compatibility & Migration Impact

- **Existing persisted browser data works as-is:** No existing `localStorage` keys (`habit-tracker:v1`, `habit-tracker:mood:v1`, `habit-tracker:migraine:v1`, `habit-tracker:theme`, `habit-tracker:group-by-category`) are renamed, removed, or reshaped on boot. Existing users upgrade with zero migration risk and zero data loss.
- **Backwards-compatible import migration:** The backup importer accepts both the canonical versioned envelope (`format: "habit-tracker-backup"`, `schemaVersion: 1`) and legacy raw `TrackerState` (`version: 1`) JSON snapshots. Omitted optional sections (`mood`, `migraine`, `preferences`) and legacy habit fields (`categories`, `shields`, `note`, `inactivePeriods`, `targetHistory`, `systemKind`) receive deterministic, idempotent defaults while preserving all historical completion counts, prior daily targets, schedule overrides, Shields, and timestamped mood/migraine/Sumatriptan entries untouched.

## Impact

- **Domain (`src/domain/`):** New pure `src/domain/backup.ts` (envelope types, structural/schema/referential validator, deterministic normalizer, summary helper) re-exported via `src/domain/habits.ts`.
- **Storage (`src/storage/`):** Optional `removeItem` + `removePreference` in `src/storage/preferences.ts`; new `src/storage/backupStorage.ts` (export snapshot builder, JSON serializer/filename formatter, atomic 5-key restore with rollback snapshot).
- **Hooks (`src/hooks/`):** Referentially stable hydration/setter actions on `useHabitTracker`, `useMoodTracker`, `useMigraineTracker`, `useTheme`, and `useBooleanPreference`, coordinated by new `src/hooks/useBackupRestore.ts`.
- **UI & Styling (`src/components/`):** Compact `Backup` trigger button in `src/components/DateNav.tsx` and accessible `src/components/BackupModal.tsx` + `src/components/BackupModal.module.css` using tokens from `src/styles/tokens.css` and button primitives from `src/styles/shared.module.css`, wired in `src/App.tsx`.
- **Tests:** Domain, storage hydration/migration/rollback, hook, modal component, and end-to-end tests reusing `src/test/helpers.ts`.
