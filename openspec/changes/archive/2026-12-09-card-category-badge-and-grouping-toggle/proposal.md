# Proposal

## Why

Always grouping the day board by category breaks up the compact multi-column grid when a user only has one or two habits per category, leaving sparse rows. Displaying each habit's category directly on its card and defaulting the day board to an ungrouped grid—while keeping a toggle to group by category whenever desired—gives users both compact density and on-demand grouping.

## What Changes

- Display a subtle category badge inside each habit card (`HabitRow`) when the habit has an assigned category (no badge for uncategorized habits).
- Add a board view toggle (`Group by category`) on the day check-off board (`DayBoard`) that switches between an ungrouped flat grid (default on first visit) and category-grouped sections.
- Persist the user's grouping preference in `localStorage` (`habit-tracker:group-by-category`) so their chosen view stays intact across page reloads.

## Capabilities

### New Capabilities
- `habit-card-category-and-grouping`: Category badge display on individual habit cards and a persisted toggle on the day check-off board to switch between ungrouped (default) and category-grouped views.

### Modified Capabilities
<!-- None: `habit-categories` is currently in-flight in `add-habit-categories` and not yet archived to `openspec/specs/`. Note: this change refines the default day-board presentation introduced by `add-habit-categories` from always-grouped to ungrouped-by-default with an opt-in grouping toggle. -->

## Impact

- **Habit card (`src/components/HabitRow.tsx`, `src/components/HabitRow.module.css`)**: Render a compact category badge on the card when `habit.category` is set, styled cleanly for both light and dark themes.
- **Day board (`src/components/DayBoard.tsx`, `src/components/DayBoard.module.css`)**: Add a `Group by category` toggle button/switch above the scheduled habits (defaulting to off/ungrouped), render a single `.list` grid when ungrouped or category-headed `.list` sections when grouped, and persist the preference in `localStorage`.
- **Tests (`src/components/DayBoard.test.tsx`, `src/App.test.tsx`)**: Update tests for ungrouped default, toggling grouped view on/off, persistence across reload, and card category badges.
