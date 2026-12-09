# Tasks

## 1. Domain Model & Storage Persistence

- [x] 1.1 Add `HabitStatus`, `InactivePeriod`, optional `inactivePeriods?: InactivePeriod[]` on `Habit`, `getInactivePeriodOnDate`, `getHabitStatusOnDate`, `pauseHabit` (validating optional `resumeOn > startDate`), `endHabit`, and `restartHabit` in `src/domain/habits.ts`, update `isNaturallyScheduled` so inactive dates are unscheduled and neutral in `getDaySummary`/`getHeatmapDays`, and verify unit tests in `src/domain/habits.test.ts` cover open pause, scheduled auto-resume, early resume, end, restart, same-day pause+resume, and heatmap neutrality.
- [x] 1.2 Update `src/storage/localStorage.ts` and `src/hooks/useHabitTracker.ts` to sanitize/persist optional `inactivePeriods` (backward-compatible with existing `habit-tracker:v1` payloads) and expose `pauseHabit`, `endHabit`, and `restartHabit`, and verify unit tests in `src/storage/localStorage.test.ts` cover legacy hydration and persistence across reload.

## 2. Edit Modal, Inactive Drawer, and Heatmap Filter UI

- [x] 2.1 Add lifecycle controls (`Pause` with optional resume date + validation, `End`, `Resume`, `Restart`) to Edit mode in `src/components/HabitFormModal.tsx` (and `.module.css`), and verify component tests in `src/components/HabitFormModal.test.tsx` cover pausing open-endedly, pausing with a future resume date, rejecting a past/today resume date, ending, resuming, and restarting.
- [x] 2.2 Update `src/components/DayBoard.tsx` (and `.module.css`) to exclude inactive habits on `date` from the active off-schedule drawer and render a collapsible `Paused & Ended habits` drawer (based on `today`) with status badges (`Paused`, `Paused until <date>`, `Ended`) and quick `Resume`/`Restart` and `Edit` controls, and verify component tests in `src/components/DayBoard.test.tsx` cover drawer visibility, status badges, and quick resume/restart actions.
- [x] 2.3 Update `src/components/VisualSummary.tsx` so paused/ended habits remain selectable in the heatmap filter (with a subtle status suffix like `(Paused)` / `(Ended)` when inactive on `today`), and verify component tests in `src/components/VisualSummary.test.tsx` confirm past active completions display while paused/ended dates render neutral.

## 3. End-to-End Integration & Verification

- [x] 3.1 Wire `today`, `pauseHabit`, `endHabit`, and `restartHabit` through `src/App.tsx`, add end-to-end tests in `src/App.test.tsx` covering pausing (with resume date), ending, restarting, heatmap history preservation, and reload persistence, and verify `npm test` and `npm run build` succeed cleanly.
