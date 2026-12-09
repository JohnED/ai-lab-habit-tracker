# Design

## Context

See `proposal.md` for motivation and `specs/habit-lifecycle/spec.md` for observable requirements. Currently, `Habit` (`src/domain/habits.ts`) has `createdAt: DateKey`, `weekdays: number[]`, and `isNaturallyScheduled(habit, date)` checks `date >= habit.createdAt && habit.weekdays.includes(getWeekday(date))`. There is no concept of paused or ended periods, so deleting a habit is the only way to stop it from appearing every day.

## Goals / Non-Goals

**Goals:**
- Model pause, auto-resume, end, and restart cleanly across arbitrary historical dates so the 12-week heatmap never misclassifies paused/ended days as missed (`zero`) days.
- Keep `localStorage` (`habit-tracker:v1`) backward-compatible with zero migration loss.
- Keep compact 4-column habit cards uncluttered by placing Pause/End controls inside `HabitFormModal` (Edit mode) and quick Resume/Restart/Edit actions in a collapsible `Paused & Ended habits` drawer below `DayBoard`.

**Non-Goals:**
- Retroactively editing past pause/end date ranges (actions take effect on `today`).
- Deleting or wiping historical completions on restart (history is always preserved).
- Automatically deleting ended habits after a retention window.

## Decisions

### 1. Date-Bounded `inactivePeriods?: InactivePeriod[]` on `Habit`
- **Choice**: Add `export type HabitStatus = 'active' | 'paused' | 'ended'` and:
  ```ts
  export interface InactivePeriod {
    kind: 'paused' | 'ended';
    startDate: DateKey; // inclusive
    endDate?: DateKey;  // exclusive (auto-resume date or actual resume/restart date)
  }
  ```
  Store `inactivePeriods?: InactivePeriod[]` on `Habit`.
- **Resolution helpers**:
  - `getInactivePeriodOnDate(habit, date)`: returns the period where `date >= p.startDate && (!p.endDate || date < p.endDate)`, if any.
  - `getHabitStatusOnDate(habit, date)`: returns `'paused' | 'ended' | 'active'`.
  - `isNaturallyScheduled(habit, date)`: requires `date >= habit.createdAt && !getInactivePeriodOnDate(habit, date) && habit.weekdays.includes(getWeekday(date))`.
- **State transitions (all pure functions in `src/domain/habits.ts`)**:
  - `pauseHabit(state, habitId, startDate, resumeOn?)`: validates `resumeOn` (if provided, must be `> startDate`), removes/truncates any existing period overlapping `startDate`, and appends `{ kind: 'paused', startDate, ...(resumeOn ? { endDate: resumeOn } : {}) }`.
  - `endHabit(state, habitId, startDate)`: closes/replaces any active pause covering `startDate` and appends `{ kind: 'ended', startDate }` (no `endDate`).
  - `restartHabit(state, habitId, restartDate)`: for any period covering `restartDate` (`restartDate >= p.startDate && (!p.endDate || restartDate < p.endDate)`), if `p.startDate === restartDate` (paused/ended and resumed the same day), removes the zero-length period; otherwise sets `p.endDate = restartDate`.
- **Rationale**: A single half-open interval list `[startDate, endDate)` handles open pauses, scheduled auto-resume dates, early manual resumes, ends, and multiple restart cycles with exact historical accuracy on the 12-week heatmap.
- **Alternatives considered**:
  - *Single `status: 'active' | 'paused' | 'ended'` + `pausedUntil?: DateKey`*: Rejected because once a habit is restarted, there is no record of which historical dates were paused/ended, causing all paused days in the last 12 weeks to suddenly turn into missed (`zero`) days on the heatmap!

### 2. Separate Collapsible `Paused & Ended habits` Drawer in `DayBoard`
- **Choice**: Partition `state.habits` in `DayBoard` into:
  1. `scheduled`: active and scheduled on `date` (rendered in the main card grid).
  2. `offSchedule`: active on `date` (`getHabitStatusOnDate(h, date) === 'active'`), not scheduled on `date` (rendered in the existing `Off-schedule habits` drawer with `+ Add for this day`).
  3. `inactive`: paused or ended on `today` (rendered in a collapsible `Paused & Ended habits (N)` drawer below `DayBoard`, showing status badge `Paused` / `Paused until <date>` / `Ended`, plus quick `Resume` / `Restart` and `Edit` buttons).
- **Rationale**: Keeps the active off-schedule bonus-day drawer focused on active habits, while giving paused and ended habits a clear, low-clutter home with one-click Resume/Restart.

### 3. Edit Modal Lifecycle Section
- **Choice**: In `HabitFormModal` (when `isEdit` is true), add a compact `Lifecycle` section below the schedule controls:
  - When active on `today`: optional `Resume on (optional)` `<input type="date">` + `Pause habit` button, and `End habit` button.
  - When paused on `today`: status note + `Resume habit` and `End habit` buttons.
  - When ended on `today`: status note + `Restart habit` button.
- **Rationale**: Keeps all habit management actions discoverable in one place without crowding the compact 4-column card footer.

## Risks / Trade-offs

- **Viewing a past date while a habit is currently paused/ended today** → Mitigation: `isNaturallyScheduled` checks `date` (the viewed date), so navigating back to a past active date still shows the habit and its check-offs normally, while the `Paused & Ended habits` drawer uses `today` so users can always find and resume/restart currently inactive habits regardless of which date they're inspecting.
- **Existing `add` overrides on a paused/ended date** → Mitigation: `getScheduleReason` still respects explicit `'add'` overrides if a user explicitly added a bonus day, while natural scheduling is suppressed by `inactivePeriods`.
