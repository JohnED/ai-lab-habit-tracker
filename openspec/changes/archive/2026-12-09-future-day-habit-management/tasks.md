# Tasks

## 1. Bounded Future Navigation (30-Day Cap & Upcoming Indicator)

- [x] 1.1 Export `MAX_FUTURE_DAYS = 30` in `src/domain/types.ts`, update `src/components/DateNav.tsx` (and `.module.css`) to allow navigating forward up to `addDays(today, MAX_FUTURE_DAYS)`, disable `Next >` at the 30-day cap, enable `Today` whenever `date !== today`, and display an `Upcoming` badge (using `shared.module.css`) when `date > today`; update `src/components/DateNav.test.tsx` to verify future navigation, the `Upcoming` badge, returning to `Today`, and the 30-day cap.

## 2. Plan-Only Future Board & Future-Dated Add/Edit/Move Wiring

- [x] 2.1 Update `src/components/DayBoard.tsx` (and `.module.css`) and `src/components/HabitRow.tsx` to disable check-off slot buttons when `date > today` (`slotsDisabled={isFuture}`) and show a subtle plan-only hint while keeping Move day, Edit, Reorder, and Off-schedule bonus-day controls active; verify component tests in `src/components/DayBoard.test.tsx` confirm slots are disabled on future dates while moving and bonus-day planning work.
- [x] 2.2 Update `src/App.tsx` to clamp `selected` to `maxDate = addDays(today, MAX_FUTURE_DAYS)` (instead of `today`), and use `effectiveDate = date > today ? date : today` as `createdAt` when adding a habit and as `effectiveDate` when editing a habit so future-day additions and target adjustments do not alter past dates' records.

## 3. End-to-End Verification

- [x] 3.1 Update `src/App.test.tsx` to cover navigating to tomorrow/future dates, disabled future check-off slots, adding and editing a habit on a future date without altering past records, moving a future occurrence to another day, and `localStorage` persistence across reload, and verify `npm run check` (lint, format:check, typecheck, test, build) passes cleanly.
