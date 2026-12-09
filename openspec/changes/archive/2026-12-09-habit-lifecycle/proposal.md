# Proposal

## Why

Life circumstances change—users go on holiday, recover from injury, or finish a seasonal goal—and right now the only way to stop seeing a habit every day is to delete it and lose all of its history. Adding lifecycle controls to pause, end, and restart habits lets users step away from or finish a habit while keeping past check-offs and heatmap history intact.

## What Changes

- Add habit lifecycle state tracking (`active`, `paused` with optional auto-resume date, and `ended`) using date-bounded inactive periods on `Habit` so past active days keep their history while paused/ended days render as neutral unscheduled days on the heatmap.
- Add **Pause** (open-ended by default, with an optional resume date), **End**, **Resume**, and **Restart** controls in the Edit Habit modal.
- Exclude paused and ended habits from the active day check-off board and from the regular off-schedule drawer on inactive dates, and display them in a collapsible **Paused & Ended habits** drawer below the day board with status badges and quick **Resume** / **Restart** and **Edit** buttons.
- Keep paused and ended habits selectable in the 12-week heatmap filter so users can still review their historical progress.
- Persist lifecycle inactive periods in `localStorage` (`habit-tracker:v1`) with full backward compatibility for existing saved habits.

## Capabilities

### New Capabilities
- `habit-lifecycle`: Pausing (open-ended or with an optional resume date), ending, and restarting habits while preserving historical check-offs, excluding inactive dates from active scheduling and heatmap misses, and managing inactive habits in a collapsible drawer.

### Modified Capabilities
<!-- None: existing capabilities in `openspec/specs/` remain intact; lifecycle status layers cleanly onto schedule resolution without altering existing requirement contracts. -->

## Impact

- **Domain (`src/domain/habits.ts`)**: Add `HabitStatus`, `InactivePeriod`, `inactivePeriods?: InactivePeriod[]` on `Habit`, plus pure helpers `getHabitStatusOnDate`, `isHabitInactiveOnDate`, `pauseHabit`, `endHabit`, and `restartHabit`. Update `isNaturallyScheduled` / `getScheduleReason` so inactive dates are unscheduled and neutral in `getDaySummary` / `getHeatmapDays`.
- **Storage & Hook (`src/storage/localStorage.ts`, `src/hooks/useHabitTracker.ts`)**: Sanitize and persist optional `inactivePeriods` in `habit-tracker:v1` (backward-compatible), and expose `pauseHabit`, `endHabit`, and `restartHabit` actions.
- **UI (`src/components/HabitFormModal.tsx`, `src/components/DayBoard.tsx`, `src/components/VisualSummary.tsx`, `src/App.tsx`)**: Add lifecycle controls to the Edit modal, add the collapsible **Paused & Ended habits** drawer to `DayBoard` (separate from active off-schedule habits), and label paused/ended habits cleanly in the heatmap filter dropdown.
- **Tests**: Unit tests for pause/end/restart/auto-resume date math and heatmap neutrality, storage round-trip/legacy hydration tests, and component/end-to-end tests.
