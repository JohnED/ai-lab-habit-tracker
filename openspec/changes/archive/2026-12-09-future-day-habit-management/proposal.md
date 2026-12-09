# Proposal

## Why

Users currently cannot navigate past Today because `DateNav` disables `Next >` on Today and `App` clamps the selected date to `<= today`. This prevents reviewing tomorrow's schedule, planning ahead, scheduling a new habit to start on an upcoming day, adjusting an upcoming daily target, or moving tomorrow's occurrence to another day. Allowing bounded forward navigation (up to 30 days ahead) while keeping future check-off slots read-only enables forward planning without compromising historical accuracy or allowing early check-offs.

## What Changes

- Enable forward date navigation up to **30 days ahead of Today** (`MAX_FUTURE_DAYS = 30`) via `Next >` (and disable `Next >` at `today + 30`), with a clear `Upcoming` badge in `DateNav` when viewing a future date (`date > today`) and `Today` button enabled whenever `date !== today`.
- Keep check-off slots disabled (plan-only) when viewing a future date (`date > today`) so habits cannot be checked off ahead of time, while keeping Move day, Edit, Reorder, and Off-schedule bonus-day planning active.
- When creating a habit while viewing a future date, set `createdAt` to the viewed date so the habit begins on that date without retroactively affecting past days.
- When editing a habit's daily target while viewing a future date, record the effective-dated `targetHistory` change from the viewed date forward (without altering past/today records).
- Allow moving a habit occurrence from a future date (such as tomorrow) to another unscheduled date and persisting all future plans in `localStorage` (`habit-tracker:v1`).

## Non-Goals

- Do **NOT** build a multi-day or week grid view yet (keep that for a future iteration).

## Capabilities

### New Capabilities
<!-- None: extends the existing `habit-tracking` capability. -->

### Modified Capabilities
- `habit-tracking`: Update `Date navigation and backfilling` to allow navigating up to 30 days ahead of Today (disabling future check-off slots instead of blocking navigation past Today) and add `View and Manage Habits on Future Days`.

## Impact

- **Domain (`src/domain/types.ts`)**: Add `MAX_FUTURE_DAYS = 30` constant. (Schedule resolution, `targetHistory`, `rescheduleOccurrence`, and `addBonusOccurrence` already support arbitrary `YYYY-MM-DD` dates cleanly.)
- **Navigation (`src/components/DateNav.tsx`, `src/components/DateNav.module.css`, `src/App.tsx`)**: Remove the `selected > today` clamp in `App.tsx` (clamping instead to `maxDate = addDays(today, MAX_FUTURE_DAYS)`), enable `Next >` up to `maxDate`, enable `Today` whenever `date !== today`, and display an `Upcoming` badge when `date > today`.
- **Board & Cards (`src/components/DayBoard.tsx`, `src/components/HabitRow.tsx`)**: Pass `readOnlySlots={date > today}` to disable slot checkboxes on future dates while keeping Move day, Edit, Reorder, and bonus-day controls usable, and display a subtle plan-only hint on future dates.
- **Create/Edit Wiring (`src/App.tsx`)**: Pass `date > today ? date : today` as `createdAt` on create and as `effectiveDate` on edit so future-day additions and target edits apply from the viewed future date without altering historical records.
- **Tests**: Update `DateNav.test.tsx`, `DayBoard.test.tsx`, and `App.test.tsx` to verify 30-day forward navigation, `Upcoming` indicator, disabled future slots, adding/editing/moving on future dates, and `localStorage` persistence.
