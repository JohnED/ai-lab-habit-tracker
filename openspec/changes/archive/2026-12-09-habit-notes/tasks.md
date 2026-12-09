# Tasks

## 1. Domain Model & Storage Persistence

- [x] 1.1 Add optional `note?: string` to `Habit` and `HabitInput` in `src/domain/types.ts`, normalize/clear notes in `addHabit` and `updateHabit` (`src/domain/schedule.ts`), sanitize `note` in `src/storage/localStorage.ts`, and verify unit tests in `src/domain/habits.test.ts` and `src/storage/localStorage.test.ts` cover creating, editing, clearing (blank/whitespace), legacy hydration, and reload persistence.

## 2. Habit Form & Card Display UI

- [x] 2.1 Add a `Note (optional)` textarea and `Clear note` control to `src/components/HabitFormModal.tsx` (and `.module.css`), and verify component tests in `src/components/HabitFormModal.test.tsx` cover creating a habit with a note, editing an existing note, and clearing/deleting a note.
- [x] 2.2 Render `habit.note` when present in `src/components/HabitRow.tsx` (and `.module.css` using `--text-sm` and `--text-secondary` tokens), and verify component tests in `src/components/DayBoard.test.tsx` confirm notes display on cards with notes and are omitted when absent.

## 3. End-to-End Verification

- [x] 3.1 Add end-to-end tests in `src/App.test.tsx` covering creating, editing, and deleting a habit note with persistence across page reload, and verify `npm run check` (lint, format:check, typecheck, test, build) passes cleanly.
