# Tasks

## 1. Refactor State Model

- [x] 1.1 Define the internal `BackupState` discriminated union (`idle | staged | success | error`), transition helper syncing `stateRef` + `setState`, and pure projection to `pendingImport` / `errorMessage` / `statusMessage` in `src/hooks/useBackupRestore.ts` while keeping `BackupRestoreController` unchanged; verify `npm run typecheck` passes.

## 2. Edge-Case Test Coverage

- [x] 2.1 Add unit tests in `src/hooks/useBackupRestore.test.tsx` covering: (a) `exportBackup` while an import is staged clears `pendingImport` and sets `statusMessage` (or `errorMessage` on download failure) with no mixed state, (b) failed `confirmImport` preserves `pendingImport` alongside `errorMessage` and `cancelImport` clears both, (c) `confirmImport` with no staged import reports the error message without invoking `onRestore`, and (d) `resetFeedback` returns to clean `null` fields; verify `npx vitest run src/hooks/useBackupRestore.test.tsx` passes.

## 3. Verification

- [x] 3.1 Run `npm run check` (`lint`, `format:check`, `typecheck`, `test`, `build`) and confirm all checks pass cleanly.
- [x] 3.2 Run `openspec validate --all --strict` and confirm all specs and changes validate with zero errors.
