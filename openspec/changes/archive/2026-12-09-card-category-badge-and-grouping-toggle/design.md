# Design

## Context

See `proposal.md` for motivation and `specs/habit-card-category-and-grouping/spec.md` for observable requirements. Currently, `DayBoard` always groups scheduled habits into category-headed sections, and `HabitRow` displays only `Bonus` / `Moved` status badges without showing `habit.category`.

## Goals / Non-Goals

**Goals:**
- Show `habit.category` cleanly inside compact `HabitRow` cards without crowding the habit title or counter.
- Default `DayBoard` to an ungrouped flat `.list` grid so compact cards pack densely (3–4 per row) even when habits span multiple categories.
- Persist the `Group by category` toggle in its own `localStorage` key (`habit-tracker:group-by-category`) with graceful fallback.

**Non-Goals:**
- Filtering the day board by a single category (the heatmap filter already handles category filtering).
- Per-category custom badge colors (use a neutral subtle badge token that works in both light and dark themes).

## Decisions

### 1. Subtle Neutral Category Badge Inside `HabitRow`
- **Choice**: Render `<span className={styles.categoryBadge}>{habit.category}</span>` on `HabitRow` (below the title/counter header row or alongside badges, styled with `background: var(--bg-subtle); color: var(--text-secondary); border: 1px solid var(--border-subtle)`). Putting it in a compact meta row right under `.header` (only when `habit.category` is present) prevents long category names like `Mental Well-being` from squeezing the habit title and `2 / 4` counter inside narrow 4-column cards.
- **Rationale**: Keeps the top title/counter row crisp on compact cards while making the category immediately scannable in ungrouped mode, and automatically adapts to dark mode via existing tokens.

### 2. Board Toolbar with `Group by category` Toggle + `localStorage` Persistence
- **Choice**: Add a small board toolbar row in `DayBoard` (visible whenever `scheduled.length > 0`) containing a toggle button (`aria-pressed={grouped}`) or labeled checkbox `Group by category`. Store `'true'` / `'false'` under `GROUP_BY_CATEGORY_KEY = 'habit-tracker:group-by-category'` in `localStorage` wrapped in `try/catch`, defaulting to `false` (ungrouped).
- **Rationale**: Keeping UI view preferences in dedicated `localStorage` keys (just like `habit-tracker:theme`) avoids coupling layout toggles to the versioned habit domain schema (`TrackerState`). When ungrouped, `DayBoard` renders `<ul className={styles.list} aria-label="Scheduled habits">`; when grouped, it renders the existing category-headed `<ul className={styles.list} aria-label={`${group.label} scheduled habits`}>` sections.

## Risks / Trade-offs

- **Existing tests in `DayBoard.test.tsx` and `App.test.tsx` currently assume grouped-by-default** → Mitigation: Update those tests to assert ungrouped default first, then click the `Group by category` toggle to verify grouped headings and persistence across reload.
