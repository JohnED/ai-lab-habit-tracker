# Tasks

## 1. Domain Model, Sync Logic, and Guards

- [x] 1.1 Extend `Habit` in `src/domain/types.ts` with `systemKind?: 'mood'`, create `src/domain/moodHabit.ts` defining `MOOD_HABIT_ID`, `MOOD_HABIT_NAME`, `MOOD_HABIT_DEFAULT_TARGET`, `MOOD_HABIT_DEFAULT_CATEGORY`, `isMoodHabit`, `ensureMoodHabit`, and `syncMoodHabitCompletions`, and re-export from `src/domain/habits.ts`; verify TypeScript compiles with `npm run typecheck`.
- [x] 1.2 Enforce built-in Mood Habit guards in `src/domain/schedule.ts` (reject/no-op `toggleHabitSlot`, `deleteHabit`, `skipOccurrence`, and `rescheduleOccurrence`, and keep `name`/`weekdays`/`systemKind` immutable in `updateHabit` while preserving `targetHistory` on target changes) and `src/domain/lifecycle.ts` (reject/no-op `pauseHabit` and `endHabit`); update `src/domain/streaks.ts` (`evaluateStreaksAndShields`) so the Mood Habit earns Shield milestones normally when `completed >= target` and resets to `0` on incomplete past days without consuming central Shields; verify with unit tests in `src/domain/moodHabit.test.ts` covering auto-seeding, capped daily completion sync, no cross-day carry-over, mood deletion sync, target increases preserving history, blocked delete/pause/end/skip/manual toggle, and earn-only Shield streaks.

## 2. Storage Sanitization & Hook Synchronization

- [x] 2.1 Update `sanitizeHabit` in `src/storage/localStorage.ts` to validate and preserve `systemKind: 'mood'` across save/load round-trips while ignoring unknown `systemKind` values; verify with unit tests in `src/storage/localStorage.test.ts`.
- [x] 2.2 Update `src/hooks/useHabitTracker.ts` to accept `moodState` (`ensureMoodHabit` + `syncMoodHabitCompletions` + `reconcileShields`) and wire `mood.state` from `src/App.tsx` into `useHabitTracker` so the Mood Habit is automatically present on load and re-syncs whenever moods or targets change; verify with hook/state tests confirming reload persistence and reactive sync.

## 3. Mood Habit Card & Restricted Edit UI

- [x] 3.1 Update `src/components/HabitRow.tsx` (and styles in `HabitRow.module.css` if needed) so built-in Mood Habit slots render read-only/disabled with an `Auto-tracked` badge and hide `Skip` and `Move day` controls while keeping `Edit` and card reordering available; verify with component tests in `src/components/DayBoard.test.tsx`.
- [x] 3.2 Update `src/components/HabitFormModal.tsx` when editing the built-in Mood Habit to lock `Name` as read-only, label the target input `Minimum moods per day`, allow editing minimum daily moods, category, and optional note, and hide `Schedule`, `LifecycleControls` (`Pause`/`End`), and `Delete`; verify with component tests in `src/components/HabitFormModal.test.tsx`.

## 4. End-to-End Integration Tests

- [x] 4.1 Update existing initial-empty-board assertions in `src/App.test.tsx` to account for the auto-added `Log Mood` habit and add end-to-end tests covering auto-seeding (`1` default), logging a mood auto-completing the card, capping surplus moods at the configured minimum, zero carry-over across adjacent days, mood deletion removing recognition on the card, editing minimum moods while preserving history, earn-only Shield milestones without Shield consumption, and disabled manual/lifecycle controls across reload.

## 5. Verification

- [x] 5.1 Run `openspec validate --all --strict` in the repo root and confirm `add-mood-habit` and all main specs pass with zero errors or warnings and no contradictory requirements remain in the delta specs.
- [x] 5.2 Run `npm run check` (lint, format:check, typecheck, test, build) and confirm all checks pass cleanly with no ESLint warnings.
