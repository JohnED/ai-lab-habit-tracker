# Proposal

## Why

Habits currently appear on the day board strictly in the order they were created, so users cannot arrange related habits next to each other (for example, grouping a morning routine side by side in the compact grid). Allowing users to reorder habit cards and remembering their chosen order lets them organize their daily board naturally.

## What Changes

- Add a pure `reorderHabit` domain operation that moves a habit to another habit's position in `TrackerState.habits` (automatically persisted in `localStorage` with no schema changes).
- Support HTML5 drag-and-drop reordering on habit cards in the day check-off board, with clear visual drop-target feedback while dragging.
- Add subtle move-earlier (`←`) and move-later (`→`) reorder controls on each habit card so reordering is also accessible via keyboard and touch devices.
- When `Group by category` is enabled, scope reordering to cards within the same category group so dragging never unintentionally changes a habit's category.

## Capabilities

### New Capabilities
- `habit-card-reordering`: Drag-and-drop and keyboard/button reordering of habit cards on the day board, scoped within category groups when grouped, with persistent ordering across dates and reloads.

### Modified Capabilities
<!-- None: no existing specs in `openspec/specs/` are modified. -->

## Impact

- **Domain (`src/domain/habits.ts`)**: Add `reorderHabit(state, sourceHabitId, targetHabitId)` pure helper preserving all completions, overrides, and habit metadata.
- **State hook (`src/hooks/useHabitTracker.ts`)**: Expose `reorderHabit` action.
- **UI (`src/components/DayBoard.tsx`, `src/components/HabitRow.tsx`, `src/components/HabitRow.module.css`, `src/App.tsx`)**: Wire drag-and-drop handlers (`draggable`, `onDragStart`, `onDragOver`, `onDrop`, `onDragEnd`) with drop-target styling, plus subtle `←` / `→` reorder buttons that move a card relative to its visible neighbors (or category-group neighbors when grouped).
- **Tests**: Unit tests for `reorderHabit` and component/end-to-end tests covering drag-and-drop, move-earlier/move-later controls, grouped-mode category boundaries, and persistence across reload.
