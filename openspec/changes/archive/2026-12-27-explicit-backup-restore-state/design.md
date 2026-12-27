# Design

## Context

See `proposal.md` for motivation. Today `src/hooks/useBackupRestore.ts` manages three separate `useState` values (`pendingImport`, `errorMessage`, `statusMessage`) plus `pendingRef` mirroring `pendingImport`. Cross-checking `openspec/specs/data-backup-restore/spec.md` against `src/hooks/useBackupRestore.ts`, `src/components/BackupModal.tsx`, and `src/App.tsx` shows no spec-to-code drift; this refactor keeps the exported `BackupRestoreController` shape and every callback signature identical.

No persistence layer, storage schema, or Supabase migration is involved.

## Goals / Non-Goals

**Goals:**
- Replace the three independent `useState` values with a single `BackupState` discriminated union.
- Eliminate ambiguous mixed states (such as `pendingImport` + `statusMessage` after exporting while an import is staged) except the intentional `{ phase: 'staged', pending, error? }` state where a failed confirm keeps the staged import available for retry/cancel alongside the error message.
- Keep `BackupRestoreController`, `BackupModal.tsx`, and `App.tsx` 100% unchanged.

**Non-Goals:**
- Changing `BackupRestoreController` to expose the discriminated union directly.
- Modifying `BackupModal.tsx` UI markup, copy, or styling.
- Modifying backup serialization, validation, `localStorage`, or Supabase persistence/migrations.

## Decisions

### 1. Discriminated Union Definition

```ts
type BackupState =
  | { phase: 'idle' }
  | { phase: 'staged'; pending: PendingBackupImport; error?: string }
  | { phase: 'success'; message: string }
  | { phase: 'error'; message: string };
```

*Rationale:* A four-phase union makes `statusMessage` and `pendingImport` mutually exclusive, while allowing an optional `error` on `staged` so a failed `confirmImport()` preserves the confirmation dialog and lets the user see the storage error and cancel or retry.

*Alternative considered:* Keeping `statusMessage` orthogonal to `staged` (rejected because it reintroduces the exact mixed-state ambiguity this refactor eliminates—export feedback is clear enough when it transitions out of `staged` or is checked via return value). Another alternative was exporting `BackupState` on `BackupRestoreController` (rejected to avoid churning `App.tsx`, `BackupModal.tsx`, and `BackupModal.test.tsx`).

### 2. Pure Transition Table

All state updates go through a small helper `updateState(next: BackupState)` (updating both `stateRef.current` synchronously and calling `setState(next)`) or pure transitions:

| Action | Outcome | Previous State | Next `BackupState` |
| --- | --- | --- | --- |
| `exportBackup` | `downloadBackup` ok | any | `{ phase: 'success', message: 'Exported backup to <filename>.' }` |
| `exportBackup` | `downloadBackup` err | any | `{ phase: 'error', message: downloadResult.error }` |
| `stageImportText` | `parseBackupJson` ok | any | `{ phase: 'staged', pending }` |
| `stageImportText` | `parseBackupJson` err | any | `{ phase: 'error', message: parsed.error }` |
| `stageImportFile` | `readBackupFileText` err | any | `{ phase: 'error', message: readRes.error }` |
| `stageImportFile` | `readBackupFileText` ok | any | delegates to `stageImportText` |
| `confirmImport` | no staged import | `idle` / `success` / `error` | `{ phase: 'error', message: 'No validated backup is staged for restore.' }` |
| `confirmImport` | `applyBackupToStorage` err | `staged` | `{ phase: 'staged', pending: current.pending, error: writeRes.error }` |
| `confirmImport` | `applyBackupToStorage` ok | `staged` | `{ phase: 'success', message: 'Backup restored successfully.' }` (after calling `onRestoreRef.current`) |
| `cancelImport` | — | any | `{ phase: 'idle' }` |
| `resetFeedback` | — | any | `{ phase: 'idle' }` |

*Note on `cancelImport` vs `resetFeedback`:* Previously `cancelImport` cleared `pendingImport` and `errorMessage` without clearing `statusMessage`, whereas `resetFeedback` cleared all three. With `BackupState`, `statusMessage` only exists in `success` (where nothing is staged), so both transitions cleanly return `{ phase: 'idle' }`.

### 3. Projection to `BackupRestoreController`

```ts
const pendingImport = state.phase === 'staged' ? state.pending : null;
const errorMessage =
  state.phase === 'error'
    ? state.message
    : state.phase === 'staged'
      ? (state.error ?? null)
      : null;
const statusMessage = state.phase === 'success' ? state.message : null;
```

*Rationale:* Pure, exhaustive derivation with zero duplicated state. Referentially stable callbacks are preserved by keeping `stateRef`, `storageRef`, `todayRef`, `onRestoreRef`, and `downloadRef`.

### 4. Schema & Persistence Impact

No schema, RLS, `localStorage`, or backup format changes are required.

## Risks / Trade-offs

- **[Risk] Exporting while an import is staged clears `pendingImport`** → This is intentional: switching to `{ phase: 'success' | 'error', message }` avoids displaying a stale confirmation prompt alongside an export result. Users can re-select the file if they still intend to restore. Add a unit test asserting this exact transition.
- **[Risk] Synchronous `stateRef` update inside callbacks** → Updating `stateRef.current = next` in the helper guarantees back-to-back calls within the same `act()` block (e.g., `stageImportText` followed immediately by `confirmImport`) observe the latest state, matching the existing `pendingRef` behavior.
