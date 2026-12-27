# Design

## Context

See `proposal.md` - Why for motivation.

Currently, `src/hooks/useCloudSync.ts` tracks sync lifecycle using:
- 3 `useState` values: `rawSyncStatus`, `rawSyncError`, `rawImportStatus`
- 5 mutable guard refs: `hydratedRef`, `replaceInFlightRef`, `lastSyncedRef`, `lastPreHydrateRef`, `pendingLocalRef`
- 2 mirroring refs: `onHydrateRef`, `latestDatasetRef`

These are updated imperatively inside:
1. Initial hydration + debounced Realtime subscription `useEffect`
2. Incremental diff push `useEffect`
3. `retrySync`, `importLocalData`, `dismissImport`, and `replaceCloudDataset` callbacks

Because `useCloudSync` returns `{ syncStatus, syncError, importStatus, importLocalData, dismissImport, retrySync, replaceCloudDataset }`, all external consumers (`src/App.tsx`, `src/components/AuthGate.tsx`) depend only on that projected view and those four action callbacks.

**Spec-to-code drift check:** Reviewed `openspec/specs/cloud-auth-sync/spec.md` overview and all 5 requirements against `src/hooks/useCloudSync.ts`. No externally observable drift affects this refactor.

## Goals / Non-Goals

**Goals:**
- Represent the cloud sync lifecycle as a single discriminated union (`CloudSyncMachine`) where each phase holds only the data valid in that phase.
- Eliminate the 3 `useState` values and 5 guard refs (`hydratedRef`, `replaceInFlightRef`, `lastSyncedRef`, `lastPreHydrateRef`, `pendingLocalRef`) in favor of machine state.
- Reject stale async completions deterministically using a monotonically increasing `epoch`.
- Keep `useCloudSync.ts` a thin React shell that performs I/O and dispatches events, with zero duplicated transition logic.
- Preserve exact observable behavior, including all existing `useCloudSync.test.tsx` assertions unmodified.

**Non-Goals:**
- Changing Supabase repository contracts, SQL migrations, Realtime debounce (`350ms`), or `localStorage` keys/shapes.
- Changing `UseCloudSyncOptions`, `CloudSyncState`, `CloudSyncStatus`, or `LegacyImportStatus` types.
- Adding retry backoff queues, offline mutation queues, or multi-tab locking.

## Decisions

### 1. Explicit `CloudSyncMachine` Discriminated Union

Each phase carries only the fields valid in that phase, plus `epoch: number` to guard against stale async completions after a repository change or disconnect:

```ts
export type ReadySyncState =
  | { kind: 'synced'; error: null }
  | { kind: 'syncing'; error: null }
  | { kind: 'error'; error: string };

export type CloudSyncMachine =
  | { phase: 'local'; epoch: number }
  | { phase: 'hydrating'; epoch: number; localSnapshot: CloudDataset }
  | { phase: 'hydrate_error'; epoch: number; localSnapshot: CloudDataset; error: string }
  | {
      phase: 'import_offered';
      epoch: number;
      emptyCloud: CloudDataset;
      localSnapshot: CloudDataset;
      error: string | null;
    }
  | {
      phase: 'importing';
      epoch: number;
      emptyCloud: CloudDataset;
      localSnapshot: CloudDataset;
    }
  | {
      phase: 'ready';
      epoch: number;
      sync: ReadySyncState;
      importStatus: Exclude<LegacyImportStatus, 'offered' | 'importing'>;
      lastSynced: CloudDataset;
      preHydrateEcho: CloudDataset | null;
    }
  | {
      phase: 'replacing';
      epoch: number;
      lastSynced: CloudDataset;
      importStatus: Exclude<LegacyImportStatus, 'offered' | 'importing'>;
      preHydrateEcho: CloudDataset | null;
    };
```

**Why this shape:**
- `lastSynced` is guaranteed non-null in `ready` and `replacing`, eliminating `if (!hydratedRef.current || !lastSyncedRef.current)` checks.
- `replaceInFlightRef` is replaced by the `replacing` phase itself, so Realtime fetches and incremental diff pushes cannot interleave with `replaceAll`.
- `pendingLocalRef` is replaced by `localSnapshot` on `hydrating`, `hydrate_error`, `import_offered`, and `importing`, and automatically dropped once `ready`.
- `import_offered` carries `error: string | null` so a failed import upload keeps the offer active (`importStatus: 'offered'`) while surfacing `syncStatus: 'error'` and preserving `localSnapshot` for retry.

### 2. Event Union & Transition Rules

```ts
export type CloudSyncSlice = keyof CloudDataset;

export type CloudSyncEvent =
  | { type: 'RESET_LOCAL' }
  | { type: 'START_HYDRATE'; localSnapshot: CloudDataset }
  | { type: 'HYDRATE_SUCCEEDED'; epoch: number; dataset: CloudDataset; isEmpty: boolean; hasLocalData: boolean }
  | { type: 'HYDRATE_FAILED'; epoch: number; error: string }
  | { type: 'START_RETRY_HYDRATE' }
  | { type: 'START_IMPORT' }
  | { type: 'IMPORT_SUCCEEDED'; epoch: number; applied: CloudDataset; preHydrateEcho: CloudDataset }
  | { type: 'IMPORT_FAILED'; epoch: number; error: string }
  | { type: 'DISMISS_IMPORT' }
  | { type: 'REALTIME_SUCCEEDED'; epoch: number; applied: CloudDataset; preHydrateEcho: CloudDataset }
  | { type: 'REALTIME_FAILED'; epoch: number; error: string }
  | { type: 'CLEAR_PRE_HYDRATE_ECHO'; epoch: number }
  | { type: 'PUSH_STARTED'; epoch: number }
  | {
      type: 'PUSH_SETTLED';
      epoch: number;
      next: CloudDataset;
      confirmedSlices: readonly CloudSyncSlice[];
      error: string | null;
    }
  | { type: 'START_REPLACE' }
  | { type: 'REPLACE_SUCCEEDED'; epoch: number; dataset: CloudDataset }
  | { type: 'REPLACE_FAILED'; epoch: number; error: string };
```

**Epoch guard:**
- `RESET_LOCAL` and `START_HYDRATE` increment `epoch` (`state.epoch + 1`) and establish a new generation.
- Every async-completion event carries `epoch`. If `event.epoch !== state.epoch`, `transitionCloudSync` returns `state` unchanged (no-op).
- `REALTIME_SUCCEEDED` and `REALTIME_FAILED` are also ignored when `state.phase === 'replacing'` (preventing a debounced Realtime fetch from racing with an atomic `replaceAll`).

**`DISMISS_IMPORT` edge case:**
Existing test `src/hooks/useCloudSync.test.tsx` (lines 73–79) asserts that after `importLocalData()` succeeds (`importStatus === 'done'`), calling `dismissImport()` transitions `importStatus` to `'dismissed'`. Therefore `DISMISS_IMPORT` MUST be handled in both phases:
- From `import_offered` → transitions to `ready` with `importStatus: 'dismissed'`, `sync: { kind: 'synced', error: null }`, `lastSynced: state.emptyCloud`, `preHydrateEcho: null`.
- From `ready` → stays in `ready`, updates `importStatus: 'dismissed'`, preserves `sync`, `lastSynced`, and `preHydrateEcho`.
- From any other phase → no-op.

**Note on `HYDRATE_SUCCEEDED` and `onHydrate`:**
When `isEmpty && hasLocalData`, the machine enters `import_offered` without calling `onHydrate` (leaving local browser data intact until the user confirms import or dismisses). Otherwise, the hook calls `applyAuthoritative(dataset)` synchronously to capture `preHydrateEcho` and obtain `applied = onHydrate(dataset) ?? dataset`, then dispatches `HYDRATE_SUCCEEDED` (or passes `applied` / `preHydrateEcho` directly into `ready`).

**Partial-slice `PUSH_SETTLED`:**
When a multi-slice incremental push settles, `PUSH_SETTLED` advances `lastSynced` **strictly** for slices listed in `confirmedSlices` (using `applyConfirmedSlices(state.lastSynced, event.next, event.confirmedSlices)`):
- Unconfirmed (failed) slices remain equal to their previous `lastSynced` value so a subsequent `retrySync()` or change detection retries only what was not confirmed.
- If `event.error === null`, `sync` becomes `{ kind: 'synced', error: null }`.
- If `event.error !== null`, `sync` becomes `{ kind: 'error', error: event.error }`.

**`preHydrateEcho` guard:**
Whenever the hook applies an authoritative cloud dataset (`HYDRATE_SUCCEEDED` non-empty, `IMPORT_SUCCEEDED`, `REALTIME_SUCCEEDED`), the machine records `preHydrateEcho` (the React props snapshot observed immediately before `onHydrate` ran).
In the incremental diff effect:
- If `state.phase === 'ready'` and `state.preHydrateEcho` is non-null:
  - If current props still equal `preHydrateEcho` (`datasetsEqual(next, state.preHydrateEcho)`), do not push and return early — preventing stale pre-hydrate React props from overwriting freshly hydrated/imported cloud state.
  - Otherwise, dispatch `CLEAR_PRE_HYDRATE_ECHO` and proceed with normal diffing against `state.lastSynced`.

### 3. `selectCloudSyncView` Projection Table

`selectCloudSyncView(state: CloudSyncMachine)` maps every machine state to the exact public view consumed by `App.tsx` and `AuthGate.tsx`:

| Machine state | `syncStatus` | `syncError` | `importStatus` |
| --- | --- | --- | --- |
| `local` | `'local'` | `null` | `'none'` |
| `hydrating` | `'syncing'` | `null` | `'none'` |
| `hydrate_error` | `'error'` | `state.error` | `'none'` |
| `import_offered` (`error === null`) | `'synced'` | `null` | `'offered'` |
| `import_offered` (`error !== null`) | `'error'` | `state.error` | `'offered'` |
| `importing` | `'syncing'` | `null` | `'importing'` |
| `ready` (`sync.kind === 'synced'`) | `'synced'` | `null` | `state.importStatus` |
| `ready` (`sync.kind === 'syncing'`) | `'syncing'` | `null` | `state.importStatus` |
| `ready` (`sync.kind === 'error'`) | `'error'` | `state.sync.error` | `state.importStatus` |
| `replacing` | `'syncing'` | `null` | `state.importStatus` |

This matches every existing state combination previously produced by the 3 `useState` values + `repository ? ... : 'local'`.

### 4. Thin Hook Shell Architecture (`useCloudSync.ts`)

- Holds a single `useState<CloudSyncMachine>(() => createInitialCloudSyncMachine(repository !== null))` or `useReducer(transitionCloudSync, ...)` plus a synchronous `machineRef` updated inside a `dispatch(event)` helper so async callbacks always read the latest state and `epoch` without stale closures.
- Keeps `onHydrateRef` and `latestDatasetRef` only for reading the latest React props/callback inside async handlers (not lifecycle state).
- Initializes `START_HYDRATE` when `repository` becomes non-null and `RESET_LOCAL` when `repository` becomes `null`.
- Delegates `pushDiff` slice-by-slice promise settlement to the hook, then dispatches `PUSH_SETTLED` with `confirmedSlices` and `firstError`.
- Existing `useCloudSync` export signatures (`CloudSyncStatus`, `LegacyImportStatus`, `UseCloudSyncOptions`, `CloudSyncState`) remain unchanged.

### Alternatives Considered

- **Keep refs + extract helper functions only:** Reduces line count slightly, but keeps illegal states representable (e.g., `hydratedRef = true` with `lastSyncedRef = null`) and does not eliminate scattered imperative mutations.
- **External state-machine library (e.g., XState):** Adds a runtime dependency and bundle weight for a single ~150-line hook with 7 states. A plain TypeScript discriminated union + pure reducer achieves full exhaustiveness checking with zero dependencies.

## Risks / Trade-offs

- **Risk:** Synchronous read-after-dispatch inside async callbacks (`retrySync`, `importLocalData`, `replaceCloudDataset`) could observe stale state if relying solely on React `useState`/`useReducer` render scheduling. → **Mitigation:** Wrap `dispatch` in a callback that computes `next = transitionCloudSync(machineRef.current, event)`, assigns `machineRef.current = next`, and calls `setMachine(next)` synchronously.
- **Risk:** `DISMISS_IMPORT` from `ready` could accidentally revert `sync` or clear `lastSynced` if not handled explicitly. → **Mitigation:** Explicitly handle `DISMISS_IMPORT` in both `import_offered` and `ready` and cover both paths in `src/hooks/cloudSyncMachine.test.ts`.
- **Risk:** Initial `HYDRATE_SUCCEEDED` with `isEmpty && hasLocalData` vs non-empty could call `onHydrate` at the wrong time. → **Mitigation:** Perform `applyAuthoritative(res.value.dataset)` only when `!(res.value.isEmpty && hasLocalDataset(localSnapshot))`, matching the existing hook behavior.

## Migration Plan

Pure internal refactor with no schema or API migration:
1. Implement `src/hooks/cloudSyncMachine.ts` and `src/hooks/cloudSyncMachine.test.ts`.
2. Refactor `src/hooks/useCloudSync.ts` to delegate state transitions and view projection to `cloudSyncMachine.ts`.
3. Verify `src/hooks/useCloudSync.test.tsx` passes unmodified and `npm run check` succeeds.
4. Rollback is a single git revert if any issue arises.
