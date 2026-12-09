# Tasks

## 1. Domain & Hook Reordering Support

- [x] 1.1 Implement `reorderHabit(state, sourceHabitId, targetHabitId)` in `src/domain/habits.ts` and expose `reorderHabit` from `src/hooks/useHabitTracker.ts`, and verify unit tests in `src/domain/habits.test.ts` and `src/storage/localStorage.test.ts` confirm reordering forward/backward, no-op on invalid/same IDs, preservation of completions/overrides, and persistence across reload.

## 2. Drag-and-Drop & Move Controls on Habit Cards

- [x] 2.1 Update `src/components/HabitRow.tsx` and `src/components/HabitRow.module.css` to support HTML5 drag-and-drop (`draggable` when reorderable and popover closed, `data-dragging` / `data-drop-target` visual feedback) and subtle `←` / `→` (`Move <name> earlier` / `Move <name> later`) buttons in the card footer with boundary disabled states.
- [x] 2.2 Update `src/components/DayBoard.tsx` and `src/App.tsx` to wire `onReorder` for both drag-and-drop and `←` / `→` buttons (scoped to the same category group when `Group by category` is enabled), and verify component tests in `src/components/DayBoard.test.tsx` cover drag-and-drop reordering, `←` / `→` controls and boundary disabled states, and ignoring cross-category drops in grouped mode.

## 3. End-to-End Verification

- [x] 3.1 Add an end-to-end test in `src/App.test.tsx` verifying card reordering and persistence across reload, and run `npm test` and `npm run build` cleanly.
