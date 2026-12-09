# Design

## Context

See `proposal.md` for motivation and `specs/habit-tracking/spec.md` for observable requirements. Currently:
- `App.tsx` clamps `date = selected > today ? today : selected`.
- `DateNav.tsx` sets `isToday = date >= today` and disables both `Today` and `Next >` whenever `date >= today`.
- `HabitRow.tsx` always enables check-off slot buttons regardless of whether `date > today`.
- The domain layer (`src/domain/schedule.ts`, `src/domain/lifecycle.ts`) already supports arbitrary `YYYY-MM-DD` dates cleanly for `addHabit(..., createdAt)`, `updateHabit(..., effectiveDate)`, `rescheduleOccurrence`, `addBonusOccurrence`, `getHabitTargetOnDate`, and `isHabitScheduledOnDate`.

## Goals / Non-Goals

**Goals:**
- Allow single-day forward navigation up to `MAX_FUTURE_DAYS = 30` days ahead of `today` with clear visual indication (`Upcoming` badge in `DateNav` and a subtle plan-only banner/note on `DayBoard`).
- Keep check-off slots disabled on future dates (`date > today`) while allowing full planning actions: adding habits starting on that future date, editing habit details/targets effective from that future date, moving occurrences from/to future dates, reordering cards, and adding/removing bonus days.
- Keep all historical records, past targets, and the 12-week history heatmap (ending on `today`) completely unaffected.

**Non-Goals:**
- Do **NOT** build a multi-day or week grid view yet (keep that for a future iteration).
- Do not allow checking off future habit slots ahead of time.
- Do not extend the 12-week history heatmap into future dates (the heatmap remains a historical 12-week view ending on `today`).

## Decisions

### 1. Bounded 30-Day Future Navigation in `DateNav` and `App`
- **Choice**: Export `MAX_FUTURE_DAYS = 30` in `src/domain/types.ts`. In `App.tsx`, compute `maxDate = addDays(today, MAX_FUTURE_DAYS)` and clamp `date = selected > maxDate ? maxDate : selected`. Pass `maxDate` (optional, defaulting to `addDays(today, MAX_FUTURE_DAYS)`) to `DateNav`.
- **Control states in `DateNav`**:
  - `isToday = date === today`
  - `isFuture = date > today`
  - `isAtMaxDate = date >= maxDate`
  - `Today` button: `disabled={isToday}` (enabled on both past and future dates so one click returns to Today).
  - `Next >` button: `disabled={isAtMaxDate}` (advances `addDays(date, 1)` clamped to `maxDate`).
  - Status badge next to formatted date: `Today` badge when `isToday`, `Upcoming` badge (composed from `shared.module.css` `.badgeMoved`) when `isFuture`.
- **Rationale**: Simple, predictable navigation that reuses existing `< Prev` / `Today` / `Next >` controls and tokens.

### 2. Plan-Only (Disabled Check-Off Slots) on Future Dates
- **Choice**: In `DayBoard.tsx`, derive `isFuture = date > today` and pass `slotsDisabled={isFuture}` to `HabitRow`. In `HabitRow.tsx`, set `disabled={slotsDisabled}` on each slot `<button role="checkbox">`, and guard `onClick` so clicking does nothing when disabled. When `isFuture` is true, render a subtle inline note on `DayBoard` (e.g., `"Planning ahead — check-offs unlock on this day."`).
- **Rationale**: Satisfies both future planning and the rule that future occurrences cannot be checked off early, while keeping Move day, Edit, Reorder, and Off-schedule bonus-day controls fully interactive.

### 3. Future-Dated Create & Edit Effective Dates in `App.tsx`
- **Choice**: When opening `HabitFormModal` while viewing `date`:
  - `effectiveDate = date > today ? date : today`
  - Creating a habit passes `createdAt = effectiveDate` (so a habit created on tomorrow starts tomorrow and doesn't appear missed today or in the past).
  - Editing a habit passes `effectiveDate` to `tracker.updateHabit(editingHabit.id, input, effectiveDate)` (so adjusting `targetPerDay` while viewing a future date applies from that future date forward without altering today's or past targets!).
  - Lifecycle actions (`Pause` / `End` / `Restart`) continue using `today` as their effective date.
- **Rationale**: Reuses the `createdAt` and `targetHistory` mechanisms already built in `src/domain/schedule.ts` with zero `localStorage` schema changes!

## Risks / Trade-offs

- **Creating a habit on a future date (`createdAt > today`) and then returning to Today** → Mitigation: On Today, `date < habit.createdAt` so `isNaturallyScheduled` is `false` and the habit appears in `Off-schedule habits` (not as missed on Today or the heatmap), and becomes naturally scheduled starting on its `createdAt` future date.
- **Viewing a future date when `VisualSummary` progress ring shows `0 / N`** → Mitigation: `VisualSummary` already computes `getDaySummary(state, date, ALL_FILTER)` for the selected `date` (showing `0 / N` for planned future instances) while the 12-week heatmap continues ending at `today`.
- **Existing tests in `DateNav.test.tsx` and `App.test.tsx` asserted `Next >` is disabled on Today** → Mitigation: Update those assertions to verify `Next >` advances into future dates up to 30 days ahead, disables at `today + 30`, and disables check-off slots on future dates.
