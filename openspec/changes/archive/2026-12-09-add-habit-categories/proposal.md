# Proposal

## Why

As users add more habits across different areas of life (such as fitness, mental well-being, health, and productivity), a flat list on the day board becomes harder to scan and review. Adding optional categories lets users group related habits together and inspect progress by life area in the heatmap.

## What Changes

- Add a category list to the habit tracker seeded with starter categories (`Fitness`, `Mental Well-being`, `Health`, `Productivity`) and allow users to create custom categories.
- Add an optional category selector (with inline custom category creation) when creating or editing a habit.
- Group scheduled habits on the day board under category headings, placing habits without a category under `Uncategorized`.
- Extend the 12-week heatmap filter dropdown so users can filter by a category in addition to `All Habits` or an individual habit.
- Persist custom categories and habit category assignments in `localStorage` with backward-compatible loading for existing saved habits that have no category.

> **Assumed defaults:** Because the "where should categories show up" preference was left unspecified, this proposal includes both recommended surfaces: category headings on the day board and category filtering in the heatmap. (Individual category badges on cards are omitted to keep cards compact, especially alongside the compact card grid change.)

## Capabilities

### New Capabilities
- `habit-categories`: Optional habit categorization with starter and user-defined categories, category-grouped day board sections, category-level heatmap filtering, and backward-compatible `localStorage` persistence.

### Modified Capabilities
<!-- None: existing `habit-tracking` capability is currently in-flight in `habit-tracker-poc` and not yet archived to `openspec/specs/`. -->

## Impact

- **Domain (`src/domain/habits.ts`)**: Add optional `category?: string` to `Habit`/`HabitInput`, `categories: string[]` (seeded with defaults) to `TrackerState`, custom category creation helper, and category filtering support in `getDaySummary` / `getHeatmapDays`.
- **Storage (`src/storage/localStorage.ts`)**: Backward-compatible parsing of existing v1 payloads lacking `categories` or `habit.category`, plus persistence of custom categories.
- **State hook (`src/hooks/useHabitTracker.ts`)**: Expose `addCategory` action and pass `category` through `addHabit` / `updateHabit`.
- **UI (`src/components/HabitFormModal.tsx`, `src/components/DayBoard.tsx`, `src/components/VisualSummary.tsx`)**: Category select + inline custom category creation in the modal, grouped category sections on the day board, and `<optgroup>` category options in the heatmap filter.
- **Tests**: Unit and component tests covering category creation, optional assignment, `Uncategorized` fallback, grouped rendering, category heatmap filtering, and backward-compatible storage loading.
