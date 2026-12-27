# Proposal

## Why

`src/hooks/useBackupRestore.ts` currently tracks three independent `useState` values (`pendingImport`, `errorMessage`, `statusMessage`), plus a mirrored `pendingRef`. Because these fields are updated separately across callbacks, ambiguous mixed states are possible—for example, clicking **Export JSON Backup** while a validated import is already staged leaves `pendingImport` and `statusMessage` (or `errorMessage`) set simultaneously—and every transition must remember to clear the unrelated setters.

Consolidating the hook's internal state into a single discriminated union (`BackupState`) makes illegal state combinations unrepresentable and centralizes state transitions while preserving the exact `BackupRestoreController` contract.

## What Changes

- Refactor internal state in `src/hooks/useBackupRestore.ts` from three `useState` hooks (`pendingImport`, `errorMessage`, `statusMessage`) to a single `useState<BackupState>` discriminated union with phases `'idle' | 'staged' | 'success' | 'error'`.
- Keep a single `stateRef` (replacing `pendingRef`) synchronized with `BackupState` so `confirmImport` reads the latest staged import without stale closures.
- Derive `pendingImport`, `errorMessage`, and `statusMessage` via a pure projection from `BackupState` so the public `BackupRestoreController` interface stays 100% unchanged.
- Add edge-case unit tests in `src/hooks/useBackupRestore.test.tsx` covering transitions such as exporting while an import is staged and keeping the staged import alongside the error after a failed confirm.

## Capabilities

### New Capabilities

None. This is a pure internal refactor with `skip_specs: true` set in `.openspec.yaml`.

### Modified Capabilities

None. No requirement in `openspec/specs/data-backup-restore/spec.md` changes.

## Spec Conflicts & Superseded Behavior

None. Checked `openspec/specs/data-backup-restore/spec.md`; all four requirements (export with metadata, pre-restore validation, backwards-compatible import/migration, and overwrite confirmation/atomic restore/accessible controls) continue to hold without behavioral change.

## Data Compatibility & Migration Impact

None. Existing persisted records in Supabase Postgres, `localStorage`, and JSON backup payloads (`schemaVersion: 1` and `2`) are completely untouched. No SQL migration or storage format change is required.

## Impact

- `src/hooks/useBackupRestore.ts` (internal state model and projection; exported `BackupRestoreController`, `PendingBackupImport`, `ExportedBackupArtifact`, and `UseBackupRestoreOptions` types remain unchanged)
- `src/hooks/useBackupRestore.test.tsx` (additional edge-case transition assertions)
- Zero changes to `src/components/BackupModal.tsx`, `src/App.tsx`, `src/storage/`, `src/domain/`, or `supabase/`.
