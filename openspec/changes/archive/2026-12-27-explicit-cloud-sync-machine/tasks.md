# Tasks

## 1. Pure State Machine Module

- [x] 1.1 Create `src/hooks/cloudSyncMachine.ts` exporting `CloudSyncMachine`, `ReadySyncState`, `CloudSyncEvent`, `CloudSyncSlice`, `createInitialCloudSyncMachine`, `transitionCloudSync`, `selectCloudSyncView`, and dataset helpers (`preferencesEqual`, `datasetsEqual`, `hasChangedSlices`, `applyConfirmedSlices`), verifying `npm run typecheck` passes for the new module.
- [x] 1.2 Create `src/hooks/cloudSyncMachine.test.ts` covering all phases, `selectCloudSyncView` projections, stale-`epoch` rejection, `DISMISS_IMPORT` from both `import_offered` and `ready`, partial-slice `PUSH_SETTLED` confirmation, `preHydrateEcho` clearing, and Realtime suppression during `replacing`, verifying `npx vitest run src/hooks/cloudSyncMachine.test.ts` passes.

## 2. Thin React Hook Shell

- [x] 2.1 Refactor `src/hooks/useCloudSync.ts` to replace the 3 `useState` hooks and 5 guard refs (`hydratedRef`, `replaceInFlightRef`, `lastSyncedRef`, `lastPreHydrateRef`, `pendingLocalRef`) with `cloudSyncMachine` state + synchronous `dispatch` helper while preserving all exported types and callback signatures, verifying `npm run typecheck` passes with no edits to `src/App.tsx` or `src/components/AuthGate.tsx`.
- [x] 2.2 Run `npx vitest run src/hooks/useCloudSync.test.tsx` without modifying the existing test file and verify all existing tests pass.

## 3. Verification

- [x] 3.1 Run `npm run check` (`lint`, `format:check`, `typecheck`, `test`, `build`) and confirm all checks pass cleanly.
- [x] 3.2 Run `openspec validate --all --strict` and confirm all OpenSpec artifacts pass strict validation with no errors or contradictory requirements.
