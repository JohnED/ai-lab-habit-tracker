# Design

## Context

See [proposal.md](./proposal.md) for the drift audit findings. Cross-checking `openspec/specs/` against `src/` and `supabase/` confirmed that all core behavior, RLS/PKCE configuration, and architectural invariants already match; only minor label/branch cleanups and stale wording remain.

## Goals / Non-Goals

**Goals:**
- Replace the stale `Migraine / Sumatriptan entries:` label in `BackupModal.tsx` with accurate pain-medication wording and display `medicationCatalogCount`.
- Remove the unreachable `isSelectedFuture && effectiveDayChoice === 'selected'` check in `PainMedicationSection.tsx` while keeping future dates blocked (`effectiveDayChoice` only allows `'today'` or `'yesterday'` when `date > today`).
- Refresh stale terminology in `cloud-auth-sync`, `data-backup-restore`, `migraine-tracking`, `mood-tracking`, and `stress-tracking`.

**Non-Goals:**
- Dropping `public.sumatriptan_entries` (kept untouched as a zero-risk rollback buffer until a separate cleanup migration is requested).
- Changing any persisted shape, backup version, or runtime behavior.

## Decisions

1. **Keep existing requirement and scenario names intact** in `MODIFIED` delta blocks (updating requirement bodies/scenario text) so `openspec validate --all --strict` passes with zero dropped scenarios.
2. **Display `medicationCatalogCount` inline in `BackupModal.tsx`** (e.g., `Pain medications (catalog / entries): X / Y`) so the confirmation prompt matches `summarizeBackup()`.
3. **Keep future-date protection enforced in both UI and domain:** `PainMedicationSection` continues restricting `effectiveDayChoice` to `'today' | 'yesterday'` when `date >= today - 1`, and `createMedicationIntakeRecord` still rejects `input.date > today`.

## Risks / Trade-offs

- **Low risk:** Pure label/dead-code cleanup and spec wording refresh. Existing tests covering `BackupModal` and `PainMedicationSection` confirm no behavioral regression.
