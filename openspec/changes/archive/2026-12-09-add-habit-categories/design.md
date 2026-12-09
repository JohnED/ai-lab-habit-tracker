# Design

## Context

See `proposal.md` for motivation and `specs/habit-categories/spec.md` for observable requirements. Currently, `TrackerState` (`src/domain/habits.ts`) stores `version: 1`, `habits`, `overrides`, and `completions` in `localStorage` under `habit-tracker:v1`, `DayBoard` renders a single flat `<ul>` of scheduled `HabitRow` items, and `VisualSummary` filters `getHeatmapDays` by `'all'` or a habit ID string.

## Goals / Non-Goals

**Goals:**
- Keep `localStorage` schema backward-compatible (`version: 1`) so existing saved habits load without migration loss.
- Keep category representation simple and deterministic across domain helpers, storage, and UI components.
- Keep category grouping composable with the separate `compact-habit-card-grid` change (each category section renders its own habit list container so a multi-column grid applies cleanly per group).

**Non-Goals:**
- Category editing/renaming, deletion, reordering, or custom color pickers (can be added in a future change if needed).
- Multi-category tagging (each habit has at most one category).
- Category badges on individual habit cards (section headings already identify the group and keep cards compact).

## Decisions

### 1. Store Categories as Plain Normalized Strings on `TrackerState`
- **Choice**: Add `DEFAULT_CATEGORIES = ['Fitness', 'Mental Well-being', 'Health', 'Productivity']` and `categories: string[]` on `TrackerState`, with optional `category?: string` on `Habit` and `HabitInput`.
- **Rationale**: Plain display-name strings avoid extra ID indirection for a POC with no rename/color metadata, make `localStorage` JSON human-readable, and simplify validation and deduplication (trimmed, case-insensitive uniqueness check).
- **Alternatives considered**:
  - *Separate `{ id, name, color }` category objects*: Rejected as unnecessary indirection when categories are not renamed or color-coded yet.
  - *Deriving categories purely from existing habits*: Rejected because starter categories and newly created categories should remain selectable even before a habit is saved with them.

### 2. Backward-Compatible `version: 1` Storage Hydration
- **Choice**: Keep `STORAGE_KEY = 'habit-tracker:v1'` and `version: 1`. In `parseTrackerState`, default missing `categories` to `[...DEFAULT_CATEGORIES]` and merge any valid `habit.category` strings found on habits into `categories` so no saved habit references an unknown category.
- **Rationale**: Existing users keep all their habits and check-offs with zero migration friction.

### 3. Prefixed Filter Values in `VisualSummary` and `getDaySummary`
- **Choice**: Support structured/prefixed filter values in `getDaySummary` / `getHeatmapDays`: `'all'`, `'category:<name>'`, `'category:__uncategorized__'`, or a habit ID (existing callers passing `'all'` or a raw habit ID keep working unchanged). Render `<optgroup label="Categories">` and `<optgroup label="Habits">` in the `<select>`.
- **Rationale**: Keeps the existing single-string `filterHabitId` signature backward-compatible while cleanly distinguishing a category name from a habit ID.

### 4. Grouped Rendering on `DayBoard`
- **Choice**: Group scheduled habits in `DayBoard` by `habit.category`, ordered by `state.categories` order, followed by any unrecognized category names alphabetically, and `Uncategorized` last. Omit groups with zero scheduled habits on the selected date. Each group renders a heading and its own `<ul className={styles.list}>` so CSS Grid card layouts apply within each category section.
- **Rationale**: Predictable ordering, no visual clutter from empty categories, and clean compatibility with multi-column card grids.

## Risks / Trade-offs

- **Case-insensitive duplicate check with plain string keys** → Mitigation: Normalize on add (`trim()`) and if a case-insensitive match already exists in `state.categories`, reuse the canonical stored casing rather than adding a duplicate.
- **Two concurrent changes (`add-habit-categories` and `compact-habit-card-grid`) touch `DayBoard`** → Mitigation: Keep `styles.list` as the per-group `<ul>` class in `DayBoard.tsx` so `compact-habit-card-grid` only needs to turn `.list` into a responsive CSS Grid without fighting category headings.
