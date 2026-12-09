# Design

## Context

See `proposal.md` for motivation and `specs/habit-tracking/spec.md` for observable requirements. Currently:
- `updateHabit` (`src/domain/schedule.ts`) iterates over `state.completions` whenever `targetPerDay` changes and rewrites every completion array for that habit via `clampSlots(slots, nextTarget)`, truncating historic completions when `targetPerDay` decreases.
- `getHabitSlots` (`src/domain/schedule.ts`) and `countCompletedSlots` / `getDaySummary` (`src/domain/summary.ts`) always use the habit's current `habit.targetPerDay`, so raising or lowering `targetPerDay` retroactively alters historic day counters and 12-week heatmap ratios.

## Goals / Non-Goals

**Goals:**
- Preserve all historic `state.completions` records verbatim when `targetPerDay` is increased or decreased (zero mutation or deletion of past completion entries).
- Preserve each historic date's effective daily target so past day boards and 12-week heatmap ratios stay accurate after target adjustments.
- Keep `localStorage` (`habit-tracker:v1`) backward-compatible for existing habits without target history.

**Non-Goals:**
- Versioning recurring `weekdays` schedules or habit names historically (only `targetPerDay` is effective-dated).
- Editing historical target changes retroactively for past dates (target edits apply from `effectiveDate`, defaulting to `today`).

## Decisions

### 1. Effective-Dated `targetHistory?: TargetChange[]` on `Habit`
- **Choice**: Add `TargetChange` to `src/domain/types.ts`:
  ```ts
  export interface TargetChange {
    /** Inclusive local date (YYYY-MM-DD) when this daily target took effect. */
    effectiveFrom: DateKey;
    targetPerDay: number;
  }
  ```
  Store optional `targetHistory?: TargetChange[]` on `Habit` (sorted ascending by `effectiveFrom`).
- **Resolution (`getHabitTargetOnDate(habit, date)`)**:
  - If `habit.targetHistory` is absent/empty, return `habit.targetPerDay`.
  - Find the last entry where `entry.effectiveFrom <= date`; if found return `entry.targetPerDay`.
  - If `date` is earlier than the earliest `targetHistory` entry (e.g., a moved/bonus day before `createdAt`), return the earliest entry's `targetPerDay`.
- **Updating (`updateHabit(state, habitId, input, effectiveDate = getTodayKey())`)**:
  - Leave `state.completions` completely untouched (remove the `clampSlots` rewrite loop entirely).
  - If `nextTarget !== prevHabit.targetPerDay`:
    - Seed `history` from `prevHabit.targetHistory ?? [{ effectiveFrom: prevHabit.createdAt, targetPerDay: prevHabit.targetPerDay }]`.
    - Upsert `{ effectiveFrom: effectiveDate, targetPerDay: nextTarget }` (replacing any existing entry with `effectiveFrom === effectiveDate` so multiple edits on the same day don't create duplicates) and sort ascending by `effectiveFrom`.
    - Update `habit.targetPerDay = nextTarget` and `habit.targetHistory = history`.
- **Rationale**: Mirrors the proven `inactivePeriods` pattern already used in `src/domain/lifecycle.ts`, keeps `habit.targetPerDay` as the current target for UI forms, and guarantees exact historical denominators on past dates and the heatmap.
- **Alternatives considered**:
  - *Snapshotting target per completion record (`completions[key] = { slots, target }`)*: Rejected because it would break the `habit-tracker:v1` `completions: Record<string, boolean[]>` schema and wouldn't record the historic target on past days with `0` completions.

### 2. Non-Destructive Slot Read & Completion Counting
- **Choice**:
  - `getHabitSlots(state, habit, date)` uses `target = getHabitTargetOnDate(habit, date)`:
    - If `!existing`, return `Array(target).fill(false)`.
    - If `existing.length < target`, pad with `false` up to `target` without altering recorded `true` slots.
    - If `existing.length >= target`, return `[...existing]` (never truncating recorded slots even if the user checked 3 slots today and then lowered today's target to 2).
  - `toggleHabitSlot(state, habitId, date, slotIndex)` validates `slotIndex` against `Math.max(getHabitTargetOnDate(habit, date), existing?.length ?? 0)` so every rendered slot remains toggleable.
  - `countCompletedSlots(slots)` counts all `true` values in `slots` without capping at `targetPerDay`, while `getDaySummary` uses `getHabitTargetOnDate(habit, date)` as the date's `target` and treats `completed >= target` as `'full'`.
- **Rationale**: Ensures recorded completions are never hidden, truncated, or lost on any date (past or present), even when a target is lowered below already-completed slots on the same day.

### 3. Backward-Compatible Storage Sanitization
- **Choice**: In `src/storage/localStorage.ts` (`sanitizeHabit`), sanitize optional `targetHistory` entries (`isDateKey(effectiveFrom)` and positive integer `targetPerDay`, deduplicated by `effectiveFrom` and sorted ascending). Existing saved habits without `targetHistory` continue loading cleanly with `habit.targetPerDay`.
- **Rationale**: Zero breaking changes to `habit-tracker:v1`.

## Risks / Trade-offs

- **User completes 3 of 3 slots on Today and then lowers Today's target to 2** → Mitigation: `getHabitSlots` returns all 3 recorded slots (`[true, true, true]`) without truncating them, `HabitRow` displays `3 / 2` (or `done / target` where `target = getHabitTargetOnDate(habit, date)`), and `getDaySummary` marks the day `'full'`. No completions are lost.
- **Existing unit test in `habits.test.ts` asserted `clampSlots` truncation on `updateHabit`** → Mitigation: Update that unit test to assert the new non-destructive preservation contract (and add explicit tests for increasing/decreasing `targetPerDay` across past and current dates).
