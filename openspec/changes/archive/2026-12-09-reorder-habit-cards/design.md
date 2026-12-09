# Design

## Context

See `proposal.md` for motivation and `specs/habit-card-reordering/spec.md` for observable requirements. `TrackerState.habits` (`src/domain/habits.ts`) is already an ordered array persisted under `habit-tracker:v1` in `localStorage`. `DayBoard` renders `scheduled` habits in `state.habits` order (either as a flat `.list` grid or partitioned into category groups that preserve each habit's relative order from `state.habits`).

## Goals / Non-Goals

**Goals:**
- Persist card ordering with zero `localStorage` schema changes by reordering `state.habits` directly.
- Support both HTML5 drag-and-drop (desktop mouse) and compact `←` / `→` buttons (keyboard, touch, and easy automated testing).
- Handle off-schedule habits gracefully: moving a card relative to its visible neighbor in the current list updates its position in `state.habits` cleanly even when hidden off-schedule habits sit between them.

**Non-Goals:**
- Adding a third-party drag-and-drop library (`@dnd-kit`, `react-beautiful-dnd`, etc.).
- Reordering category sections themselves (categories stay in `state.categories` order, `Uncategorized` last).
- Dragging a habit across category groups to reassign its category.

## Decisions

### 1. Reorder `TrackerState.habits` Directly via `reorderHabit(state, sourceId, targetId)`
- **Choice**: Add a pure function `reorderHabit(state, sourceHabitId, targetHabitId)` in `src/domain/habits.ts`:
  - Find `fromIndex` and `toIndex` in `state.habits`.
  - If either is `-1` or `fromIndex === toIndex`, return `state` unchanged.
  - Splice the habit out of `fromIndex` and insert it at `toIndex`.
- **Rationale**: Reuses the existing persisted array order with zero migration risk, automatically preserves the user's relative ordering across all dates (even when different weekdays are scheduled), and naturally maintains within-category order when `Group by category` is toggled on.
- **Alternatives considered**:
  - *Separate `order: string[]` map or `position: number` field*: Rejected as redundant with `state.habits` array order and prone to drift when habits are added or deleted.

### 2. HTML5 Drag-and-Drop + Subtle `←` / `→` Controls on `HabitRow`
- **Choice**:
  - Make each `HabitRow` `<li>` `draggable={canReorder}` (enabled when its containing list has 2+ cards) with `onDragStart`, `onDragOver` (`e.preventDefault()`), `onDrop`, and `onDragEnd`.
  - Track `draggedId` and `dropTargetId` in `DayBoard` state. When `grouped` is true, `canDrop(draggedId, targetId)` returns true only when both habits have the same `category` (or both are uncategorized).
  - Style dragging state (`opacity: 0.55`) and drop target state (`border-color: var(--accent-primary); box-shadow: 0 0 0 2px var(--accent-soft)`) via `data-dragging` and `data-drop-target` attributes on `.row`.
  - In `.actions`, place subtle `←` (`aria-label={`Move ${habit.name} earlier`}`) and `→` (`aria-label={`Move ${habit.name} later`}`) buttons aligned to the right side of the footer row (only rendered when the list has 2+ cards), disabled at the first/last index of the current visible list (or category group).
- **Rationale**: Zero dependencies, crisp visual feedback during drag, full keyboard/touch accessibility, and clean compact footprint inside 4-column cards.

## Risks / Trade-offs

- **Dragging starts accidentally when clicking interactive elements inside the card** → Mitigation: Buttons and inputs inside `HabitRow` handle clicks natively; disable `draggable` while the Move-day popover is open so interacting with `<input type="date">` is never interrupted by drag initiation.
- **HTML5 drag-and-drop does not work on mobile touch browsers** → Mitigation: The `←` / `→` buttons provide first-class touch and keyboard reordering on every viewport.
