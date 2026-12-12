# Tasks

## 1. Domain Backup Schema, Validation, and Deterministic Migration

- [x] 1.1 Create `src/domain/backup.ts` defining `BACKUP_FORMAT`, `BACKUP_SCHEMA_VERSION`, `HabitTrackerBackupV1`, `BackupPreferencesSnapshot`, `NormalizedBackupData`, `BackupSummary`, `createBackupPayload`, `summarizeBackup`, `validateAndNormalizeBackup`, and `parseBackupJson` returning `Result<NormalizedBackupData>` (supporting both canonical `v1` envelopes and legacy raw `TrackerState` `v1` snapshots with deterministic, idempotent defaults and strict record/referential validation), and re-export from `src/domain/habits.ts`; verify TypeScript compiles with `npm run typecheck`.
- [x] 1.2 Add unit tests in `src/domain/backup.test.ts` covering valid `v1` envelopes, legacy raw `TrackerState` `v1` migration, omitted optional sections/fields (`categories`, `shields`, `mood`, `migraine`, `preferences`), idempotent round-trips preserving historical records, malformed JSON, unsupported `schemaVersion`, corrupted habit/mood/migraine/Sumatriptan records, duplicate IDs, and broken referential keys; verify with `npx vitest run src/domain/backup.test.ts`.

## 2. Storage Boundary and Atomic Restore Persistence

- [x] 2.1 Extend `StorageLike` in `src/storage/preferences.ts` with optional `removeItem?: (key: string) => void` and export `removePreference`, update `memoryStorage` in `src/test/helpers.ts` to support `removeItem`, and implement `src/storage/backupStorage.ts` (`buildBackupPayload`, `serializeBackup`, `formatBackupFilename`, and `applyBackupToStorage` with 5-key pre-write snapshot rollback on write failure returning `Result<NormalizedBackupData>`); verify with `npm run typecheck`.
- [x] 2.2 Add storage hydration, migration, and rollback verification tests in `src/storage/backupStorage.test.ts` reusing `src/test/helpers.ts` (`memoryStorage`, `seedWaterAndRun`) against realistic full payloads, legacy payloads missing newer fields/sections, malformed/partial data, explicit vs unset (`null`) theme preference restoration, and simulated storage write/quota errors; verify with `npx vitest run src/storage/backupStorage.test.ts`.

## 3. Hook State Synchronization and Backup Orchestration

- [x] 3.1 Add referentially stable hydration/setter actions to `src/hooks/useHabitTracker.ts` (`replaceTrackerState`), `src/hooks/useMoodTracker.ts` (`replaceMoodState`), `src/hooks/useMigraineTracker.ts` (`replaceMigraineState`), `src/hooks/useTheme.ts` (`setThemePreference` supporting `'light' | 'dark' | null`), and `src/hooks/usePreference.ts` (optional setter in `useBooleanPreference`); verify existing hook tests still pass with `npx vitest run src/storage/localStorage.test.ts src/hooks/`.
- [x] 3.2 Create `src/hooks/useBackupRestore.ts` coordinating export payload/filename generation, staged JSON validation (`Result<PendingBackupImport>`), confirmed atomic storage restore + live hook hydration (`Result<NormalizedBackupData>`), cancellation, and feedback state, and add unit tests in `src/hooks/useBackupRestore.test.tsx`; verify with `npx vitest run src/hooks/useBackupRestore.test.tsx`.

## 4. Accessible Backup & Restore Modal UI and App Integration

- [x] 4.1 Create `src/components/BackupModal.tsx` and `src/components/BackupModal.module.css` (using design tokens from `src/styles/tokens.css` and button primitives via `composes:` from `src/styles/shared.module.css`) with client-side JSON download trigger, accessible file input (`unique id`, `name="backup-file"`, explicit `<label htmlFor>`), `role="alertdialog"` overwrite confirmation summary (`Cancel` / `Confirm restore`), and non-crashing `role="alert"` / `role="status"` feedback; add component tests in `src/components/BackupModal.test.tsx` and verify with `npx vitest run src/components/BackupModal.test.tsx`.
- [x] 4.2 Add a compact `Backup` header button in `src/components/DateNav.tsx` and `src/components/DateNav.module.css` and wire `useBackupRestore` and `BackupModal` in `src/App.tsx` with zero direct `localStorage` access in UI components; add end-to-end tests in `src/App.test.tsx` covering full export, valid import with confirmation and reload persistence, cancellation preserving existing data, malformed/corrupted file rejection, legacy payload restore, and `assertAllDocumentFormFieldsValid` with `BackupModal` open, and verify with `npx vitest run src/components/DateNav.test.tsx src/App.test.tsx`.

## 5. Final Verification Gates

- [x] 5.1 Run `openspec validate add-json-backup-restore --strict` and `openspec validate --all --strict` and confirm zero errors, warnings, or contradictory requirements in the delta specs.
- [x] 5.2 Run `npm run check` (`lint`, `format:check`, `typecheck`, `test`, `build`) and confirm all checks pass with zero warnings.
