# Proposal

## Why

`src/hooks/useCloudSync.ts` currently coordinates authentication transitions, initial hydration, legacy local import, Realtime refreshes, incremental diff pushes, retries, and atomic dataset replacement across 3 `useState` hooks (`rawSyncStatus`, `rawSyncError`, `rawImportStatus`) and 5 mutable guard refs (`hydratedRef`, `replaceInFlightRef`, `lastSyncedRef`, `lastPreHydrateRef`, `pendingLocalRef`). Because those flags can drift out of sync across overlapping async effects, illegal states are representable at runtime and the transition logic cannot be unit-tested without mounting React hooks and timers. Extracting a pure, explicit discriminated-union state machine into `src/hooks/cloudSyncMachine.ts` makes impossible states unrepresentable and isolates transition rules from React side effects without changing any external API or user-visible behavior.

## What Changes

- Add `src/hooks/cloudSyncMachine.ts` exporting:
  - The `CloudSyncMachine` discriminated union (`local`, `hydrating`, `hydrate_error`, `import_offered`, `importing`, `ready`, `replacing`) and `ReadySyncState`.
  - The `CloudSyncEvent` union and pure reducer `transitionCloudSync(state, event)`.
  - Pure projection helper `selectCloudSyncView(state)` returning `{ syncStatus, syncError, importStatus }`.
  - Pure slice-diff/confirmation helpers (`datasetsEqual`, `preferencesEqual`, `applyConfirmedSlices`, `hasChangedSlices`) used by both the machine and the hook shell.
- Add `src/hooks/cloudSyncMachine.test.ts` covering every valid transition, illegal/ignored transitions, stale `epoch` rejection, `DISMISS_IMPORT` from both `import_offered` and `ready`, partial-slice `PUSH_SETTLED`, `preHydrateEcho` clearing, and `selectCloudSyncView` projections.
- Refactor `src/hooks/useCloudSync.ts` into a thin React shell that owns the `useReducer` (or ref-mirrored state machine), Realtime subscription/debounce timer, `repository` calls, `onHydrate` callback, and `localStorage` snapshot reading, while delegating all lifecycle state transitions and view projection to `cloudSyncMachine.ts`.
- Keep the exported types (`CloudSyncStatus`, `LegacyImportStatus`, `UseCloudSyncOptions`, `CloudSyncState`) and hook signature unchanged so `src/App.tsx`, `src/components/AuthGate.tsx`, and `src/hooks/useCloudSync.test.tsx` require zero edits.

## Capabilities

### New Capabilities
None. This is an internal refactor with zero new externally observable capabilities (`skip_specs: true` is set in `.openspec.yaml`).

### Modified Capabilities
None. Existing baseline requirements in `openspec/specs/cloud-auth-sync/spec.md` are unchanged.

## Spec Conflicts & Superseded Behavior

No spec conflicts or superseded behaviors. All requirements in `openspec/specs/cloud-auth-sync/spec.md` (single-user OAuth, normalized RLS persistence and Realtime sync, idempotent one-click legacy import, Cloudflare Workers Static Assets config, and mobile layout) remain intact and unchanged.

## Data Compatibility & Migration Impact

None. This change does not alter any persisted schema, `localStorage` key or payload format, JSON backup format, or Supabase table/migration/RPC. Existing cloud rows and legacy browser records work as-is.

## Impact

- **New files:**
  - `src/hooks/cloudSyncMachine.ts`
  - `src/hooks/cloudSyncMachine.test.ts`
- **Modified files:**
  - `src/hooks/useCloudSync.ts`
- **Unchanged consumers & tests:**
  - `src/App.tsx`
  - `src/components/AuthGate.tsx`
  - `src/hooks/useCloudSync.test.tsx` (must pass unmodified)
  - `src/storage/*`, `src/domain/*`, `supabase/*`
