# Proposal

## Why

Standard habits currently enforce a recurring `Times per day` target (versioned effective-date forward via the Edit Habit modal), leaving no quick way to add one-off extra repetitions on a single day without altering future days. Adding a dashed circle `+` button directly next to a habit card's check-off checkboxes lets users add ad hoc additional `Times per day` for that selected day only while keeping the habit's recurring schedule and all other dates untouched.

## What Changes

- **Dashed `+` circle control on standard habit cards:** Render a slot-sized dashed circular button containing `+` immediately next to the check-off slot checkboxes on scheduled standard habit cards (excluding built-in auto-tracked system habits `Log Mood` and `Log Migraine`). Render only the dashed `+` control on the card face (no `−` button on the card).
- **Single-day unchecked slot addition and effective target increment:** Clicking `+` appends one unchecked checkable slot for that habit on the currently selected date only, raising that day's effective target (`baseTarget + extraTarget`, e.g., `1 / 1` becomes `1 / 2`) without mutating `habit.targetPerDay`, `habit.targetHistory`, or any other date. Works on Today, past dates (backfilling), and future dates up to 30 days ahead (as a planning action while future check-off checkboxes remain disabled).
- **Full daily progress, heatmap, streak, and Shield integration:** All slots on that day (base target plus any ad hoc extra slots) count toward the card's completion state (`completed >= effectiveTarget`), `VisualSummary` daily totals and 12-week heatmap ratios, and consecutive-day streak and central Shield evaluation.
- **Remove ad hoc extra slots via the Edit Habit modal:** When the user clicks `Edit` on a standard habit card for a date that has ad hoc extra slots (`extraTarget > 0`), the Edit Habit modal displays a single-day extra-times section for that selected date allowing the user to remove extra slots (one at a time or all extra slots for that date, down to the base target) without changing recurring `Times per day` or historical records on other dates.
- **Backwards-compatible cloud and local-cache persistence and JSON backup coverage:** Persist sparse positive-integer per-date extra target counts (`extraTargets?: Record<string, number>`, keyed by `${habitId}:${date}`) inside `TrackerState` (`habit-tracker:v1`, `version: 1`), `HabitTrackerBackupV1` (`schemaVersion: 1`), and Supabase Postgres (`public.habit_extra_targets` with RLS, `supabase_realtime`, and transactional `replace_user_data` RPC coverage) while keeping the browser `localStorage` read cache in sync.

## Capabilities

### New Capabilities

<!-- None: extends the existing `habit-tracking` capability. -->

### Modified Capabilities

- `habit-tracking`: Extend multi-instance daily check-off slots, bounded future-day planning actions, and cloud persistence with local read cache to support per-day ad hoc extra target slots via a dashed `+` card control and Edit-modal removal, and add an explicit requirement defining single-day ad hoc extra target slot behavior.

## Spec Conflicts & Superseded Behavior

An audit of all 17 baseline specs in `openspec/specs/` (`cloud-auth-sync`, `data-backup-restore`, `form-accessibility`, `habit-board-layout`, `habit-card-category-and-grouping`, `habit-card-reordering`, `habit-categories`, `habit-lifecycle`, `habit-notes`, `habit-tracking`, `migraine-habit`, `migraine-tracking`, `mood-habit`, `mood-tracking`, `stress-tracking`, `theme-mode`, `unified-journal`) and `openspec/changes/archive/` identified three requirements in `openspec/specs/habit-tracking/spec.md` that must be explicitly `MODIFIED` so no contradictory behavior remains active:

- `habit-tracking` — **Multi-instance daily check-off slots** (MODIFIED): Previously specified rendering one slot strictly for each unit of the habit's recurring daily target `N`; updated to render one slot per unit of the habit's effective daily target (`N` plus any single-day ad hoc extra slots) alongside the dashed `+` control on standard habits while keeping built-in auto-tracked system habits (`Log Mood`, `Log Migraine`) read-only without `+`.
- `habit-tracking` — **Date navigation, backfilling, and bounded future planning** (MODIFIED): Updated to include adding and removing ad hoc extra slots among the planning actions available on future dates (up to 30 days ahead) while check-off slots remain disabled.
- `habit-tracking` — **Cloud persistence with local read cache** (MODIFIED; renamed from `Single-browser persistence`): Updated to include per-date ad hoc extra targets alongside habits, overrides, completions, and Shields, with explicit backwards-compatible loading of pre-existing payloads.

No requirements are retired or conflicted across the remaining 16 baseline specs:
- `mood-habit` and `migraine-habit` remain read-only and auto-tracked without manual ad hoc `+` controls.
- `habit-board-layout` already wraps multi-instance slots cleanly inside compact cards via flexbox wrapping.
- `form-accessibility` remains fully satisfied because neither the dashed `+` button nor Edit-modal remove buttons introduce unlabeled form inputs.
- `data-backup-restore` continues under `schemaVersion: 1` with optional `tracker.extraTargets` support.
- `cloud-auth-sync` is satisfied via the `public.habit_extra_targets` table (owner-only RLS, explicit `anon` revoke, `supabase_realtime`, and transactional `replace_user_data` RPC).
- `unified-journal` is unaffected.

## Data Compatibility & Migration Impact

- **Existing persisted records work as-is (no schema version bump or destructive migration required):** Pre-existing `habit-tracker:v1` payloads (`TrackerState` without `extraTargets`), older `v1` JSON backups (both canonical `HabitTrackerBackupV1` envelopes and legacy raw `TrackerState` `v1` snapshots), and existing cloud accounts (where `public.habit_extra_targets` starts empty) load deterministically with `extraTargets` defaulting to empty (`0` extra slots on every date).
- **Historical integrity preserved:** Existing habits, recurring `targetHistory`, historical completion arrays, schedule overrides, central Shields, mood entries, migraine and Sumatriptan records, stress entries, journal entries, and UI preferences remain completely untouched without retroactive mutation.

## Impact

- **Domain (`src/domain/`):** Extend `TrackerState` in `src/domain/types.ts` with optional `extraTargets?: Record<string, number>`; add `getHabitBaseTargetOnDate`, `getHabitExtraTargetOnDate`, updated `getHabitTargetOnDate(habit, date, extraTargets?)`, `addExtraSlot`, and `removeExtraSlot` (plus cleanup/move synchronization in `deleteHabit`, `rescheduleOccurrence`, and `removeAddedOccurrence`) in `src/domain/schedule.ts`; pass `state.extraTargets` in `src/domain/summary.ts` and `src/domain/streaks.ts`; strip stray system-habit extra targets in `src/domain/moodHabit.ts` and `src/domain/migraineHabit.ts`; support optional `extraTargets` validation in `src/domain/backup.ts`; re-export new helpers via `src/domain/habits.ts`.
- **Database, Storage & Hooks (`supabase/`, `src/storage/`, `src/hooks/`):** Add `public.habit_extra_targets` (RLS, `anon` revoke, `set_updated_at`, `supabase_realtime`) and `extra_targets` support in `public.replace_user_data(jsonb)` via `supabase/migrations/20261222163000_hardening_and_extra_targets.sql`; sync `habit_extra_targets` in `src/storage/cloudRepository.ts` (paginated reads, upsert, transactional RPC replace, and batched composite-key deletes); sanitize optional `extraTargets` in `src/storage/localStorage.ts` (`parseTrackerState`); expose referentially stable `addExtraSlot` / `removeExtraSlot` actions in `src/hooks/useHabitTracker.ts`.
- **UI & Styles (`src/components/`, `src/App.tsx`):** Render the dashed circular `+` button in `src/components/HabitRow.tsx` and `src/components/HabitRow.module.css` using `src/styles/tokens.css`; pass effective targets and `onAddExtraSlot` (surfacing failures through `bonusError`) via `src/components/DayBoard.tsx`; add single-day extra-slot removal controls in `src/components/HabitFormModal.tsx` and `src/components/HabitFormModal.module.css`; wire selected date, extra count, and handlers in `src/App.tsx`.
- **Tests (`src/`):** Covered across `src/domain/habits.test.ts`, `src/domain/backup.test.ts`, `src/storage/localStorage.test.ts`, `src/storage/cloudRepository.test.ts`, `src/hooks/useHabitTracker.test.tsx`, `src/components/DayBoard.test.tsx`, and `src/components/HabitFormModal.test.tsx`, with remaining gap-fill checks tracked in `tasks.md` (`4.3`).
