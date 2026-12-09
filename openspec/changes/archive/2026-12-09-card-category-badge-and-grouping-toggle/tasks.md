# Tasks

## 1. Category Badge on Habit Cards

- [x] 1.1 Update `src/components/HabitRow.tsx` and `src/components/HabitRow.module.css` to render a compact category badge when `habit.category` is present (omitting it when uncategorized), and verify component tests in `src/components/DayBoard.test.tsx` confirm categorized habits show their badge and uncategorized habits do not.

## 2. Ungrouped Default & Persisted Grouping Toggle

- [x] 2.1 Update `src/components/DayBoard.tsx` and `src/components/DayBoard.module.css` to default to an ungrouped flat `.list` grid, add a `Group by category` toggle (`aria-pressed`) persisted under `habit-tracker:group-by-category` in `localStorage` (with `try/catch` fallback), and render category-headed sections only when enabled; verify component tests in `src/components/DayBoard.test.tsx` cover ungrouped default, toggling grouped view on/off, and persistence across remount.

## 3. End-to-End Verification

- [x] 3.1 Update `src/App.test.tsx` to cover card category badges, ungrouped default, toggling `Group by category`, and persistence across reload, and verify `npm test` and `npm run build` succeed cleanly.
