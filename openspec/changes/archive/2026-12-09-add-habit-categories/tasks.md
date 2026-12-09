# Tasks

## 1. Domain Model & Storage Persistence

- [x] 1.1 Add `DEFAULT_CATEGORIES`, optional `category?: string` on `Habit`/`HabitInput`, `categories: string[]` on `TrackerState`, `addCategory` helper (trim + case-insensitive dedupe), and category filter support (`category:<name>` and `category:__uncategorized__`) in `getDaySummary`/`getHeatmapDays` in `src/domain/habits.ts`, and verify unit tests in `src/domain/habits.test.ts` cover starter defaults, custom category deduplication, category assignment/clearing, and category heatmap aggregation.
- [x] 1.2 Update `src/storage/localStorage.ts` and `src/hooks/useHabitTracker.ts` to persist `categories` and `habit.category` with backward-compatible hydration for legacy v1 payloads lacking category fields, and verify unit tests in `src/storage/localStorage.test.ts` confirm legacy payloads load under `Uncategorized` with starter categories populated and custom categories round-trip across reloads.

## 2. Habit Form, Day Board Grouping, and Heatmap Filter UI

- [x] 2.1 Update `src/components/HabitFormModal.tsx` (and `.module.css`) with an optional Category dropdown (starter + custom categories + `None`) and inline custom category creation input/button, and verify component tests in `src/components/HabitFormModal.test.tsx` cover creating a habit with/without a category, creating a custom category inline, duplicate/blank handling, and editing/clearing a category.
- [x] 2.2 Update `src/components/DayBoard.tsx` (and `.module.css`) to group scheduled habits under category headings (`state.categories` order, `Uncategorized` last, omitting empty categories on the selected day), keeping each group's list rendered with the shared list class, and verify component tests in `src/components/DayBoard.test.tsx` cover multi-category grouping, `Uncategorized` placement, and hidden empty categories.
- [x] 2.3 Update `src/components/VisualSummary.tsx` to include a `Categories` `<optgroup>` (including `Uncategorized` when uncategorized habits exist) alongside `All Habits` and individual habits, and verify component tests in `src/components/VisualSummary.test.tsx` cover category-level heatmap filtering.

## 3. Integration & Verification

- [x] 3.1 Wire `categories` and `addCategory` through `src/App.tsx`, update end-to-end tests in `src/App.test.tsx` covering custom category creation, grouped day board display, category heatmap filtering, and persistence across reload, and verify `npm test` and `npm run build` succeed cleanly.
