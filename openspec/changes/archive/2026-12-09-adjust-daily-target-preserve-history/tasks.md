# Tasks

## 1. Effective-Dated Target History & Non-Destructive Completions (Domain & Storage)

- [x] 1.1 Add `TargetChange` and optional `targetHistory?: TargetChange[]` on `Habit` in `src/domain/types.ts`, implement `getHabitTargetOnDate(habit, date)` in `src/domain/schedule.ts`, update `updateHabit(state, habitId, input, effectiveDate = getTodayKey())` to record effective-dated target changes without mutating or clamping `state.completions`, update `getHabitSlots` and `toggleHabitSlot` to use `getHabitTargetOnDate` without truncating existing completions, and update `countCompletedSlots` / `getDaySummary` in `src/domain/summary.ts` to preserve full completion counts against each date's effective target; verify unit tests in `src/domain/habits.test.ts` cover increasing and decreasing `targetPerDay` across past and current dates without altering historic records or past heatmap ratios.
- [x] 1.2 Sanitize and persist optional `targetHistory` in `src/storage/localStorage.ts` (backward-compatible with existing `habit-tracker:v1` payloads) and pass optional `effectiveDate` through `updateHabit` in `src/hooks/useHabitTracker.ts`, and verify unit tests in `src/storage/localStorage.test.ts` confirm `targetHistory` and historic completions round-trip across reloads and legacy payloads hydrate cleanly.

## 2. UI Wiring & End-to-End Verification

- [x] 2.1 Pass `today` to `tracker.updateHabit(editingHabit.id, input, today)` in `src/App.tsx` and pass `target={getHabitTargetOnDate(habit, date)}` into `HabitRow` (`src/components/DayBoard.tsx`, `src/components/HabitRow.tsx`) so cards display `done / target` accurately even when recorded completions exceed a lowered target; verify component tests in `src/components/DayBoard.test.tsx` pass.
- [x] 2.2 Add end-to-end tests in `src/App.test.tsx` verifying increasing and decreasing a habit's times per day preserves historic completion records and heatmap shading on past dates while updating today's target across page reloads, and verify `npm run check` (lint, format:check, typecheck, test, build) passes cleanly.
