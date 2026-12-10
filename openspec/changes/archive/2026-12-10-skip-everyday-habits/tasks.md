# Tasks

## 1. Domain & Storage Support for Everyday Habit Skips

- [x] 1.1 Add `isUserSkip?: boolean` and `useShield?: boolean` to `DateOverride` in `src/domain/types.ts`, add `isEverydayHabit`, `skipOccurrence`, and `unskipOccurrence` to `src/domain/schedule.ts` (re-exported via `src/domain/habits.ts`), and update `evaluateStreaksAndShields` in `src/domain/streaks.ts` so user skips with `useShield: true` deduct 1 Shield and freeze the streak while user skips without a Shield reset the streak without deducting a Shield.
- [x] 1.2 Update `sanitizeOverride` in `src/storage/localStorage.ts` to preserve `isUserSkip` and `useShield`, expose `skipOccurrence` and `unskipOccurrence` in `src/hooks/useHabitTracker.ts`, and add unit & storage tests in `src/domain/habits.test.ts` and `src/storage/localStorage.test.ts`.

## 2. UI Controls, Confirmation Prompt & Collapsible Skipped Drawer

- [x] 2.1 Update `src/components/HabitRow.tsx` (and `.module.css`) so everyday habits (`isEverydayHabit`) show `Skip` instead of `Move day`, while set-day habits keep `Move day`; add the inline `Skip` confirmation popover offering **Skip & use Shield** (when a Shield and active streak are available) and **Skip without Shield** (plus Cancel).
- [x] 2.2 Update `src/components/DayBoard.tsx` and `src/App.tsx` to pass `skipOccurrence` / `unskipOccurrence` and `shieldCount`, separate user-skipped habits from `Off-schedule habits`, and render the collapsible `Skipped` drawer at the bottom of the page with `Shielded` badge and `Restore` button returning the habit to its original position (and refunding any used Shield).

## 3. Component & End-to-End Verification

- [x] 3.1 Add component tests in `src/components/DayBoard.test.tsx` and end-to-end tests in `src/App.test.tsx` verifying: `Move day` is hidden and `Skip` is shown on everyday habits (and vice versa on set-day habits), skipping with a Shield deducts 1 Shield and retains the streak, skipping without a Shield resets the streak without spending a Shield, restoring from the collapsible `Skipped` section returns the habit to its original position and refunds the Shield, subsequent days show the habit in its original position, and `npm run check` passes cleanly.
