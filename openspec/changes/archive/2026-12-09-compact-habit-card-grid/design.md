# Design

## Context

See `proposal.md` for motivation and `specs/habit-board-layout/spec.md` for observable requirements. Currently, `src/styles/tokens.css` constrains `--max-width` to `880px`, `DayBoard.module.css` lays out `.list` as `display: flex; flex-direction: column;`, and `HabitRow.module.css` uses `16px` padding and `40px` slot buttons.

## Goals / Non-Goals

**Goals:**
- Fit 4 cards per row cleanly on desktop (`>= 960px`) and 3 per row on medium screens (`680px–959px`), stepping down to 2 (`440px–679px`) and 1 (`< 440px`) on phones.
- Preserve accessibility (clear focus rings, readable text, clickable slot targets `>= 32px`).
- Compose cleanly with `add-habit-categories` by applying the grid directly to `.list` in `DayBoard.module.css` (whether there is one flat `.list` or one `.list` per category section).

**Non-Goals:**
- Changing domain logic, data structures, or persistence.
- Drag-and-drop card reordering or masonry (non-aligned) layouts.
- Changing the layout of `VisualSummary` or `DateNav` beyond allowing them to fill the wider container cleanly.

## Decisions

### 1. Explicit Responsive Breakpoints on `.list` + Wider Container
- **Choice**: Increase `--max-width` in `src/styles/tokens.css` from `880px` to `1120px`, and style `.list` in `src/components/DayBoard.module.css` with CSS Grid:
  - Default (`>= 960px`): `grid-template-columns: repeat(4, minmax(0, 1fr))`
  - `@media (max-width: 959px)`: `repeat(3, minmax(0, 1fr))`
  - `@media (max-width: 679px)`: `repeat(2, minmax(0, 1fr))`
  - `@media (max-width: 439px)`: `1fr`
- **Rationale**: Explicit breakpoints guarantee the user's requested 3-or-4-per-line desktop density instead of `auto-fill` unexpectedly dropping to 2 or expanding to 5. Using `minmax(0, 1fr)` prevents long habit names or date inputs from blowing out a column's width.
- **Alternatives considered**:
  - *`repeat(auto-fill, minmax(220px, 1fr))`*: Rejected because column count varies less predictably around container padding and can jump to 5 columns on very wide screens if max-width increases later.

### 2. Compact Flex-Column Card Internals in `HabitRow.module.css`
- **Choice**: Make `.row` a vertical flex container (`display: flex; flex-direction: column;`) with tighter padding (`var(--space-3)`), slightly smaller checkable slot circles (`32px × 32px` with `6px` gap), `min-width: 0` + word wrapping on `.name`, `margin-top: auto` on `.actions` so Edit/Move align across cards in a row, and `width: 100%; max-width: 100%;` on the Move-day `<input type="date">`.
- **Rationale**: Equal-height grid cards look tidy when action links sit on a shared baseline, and `32px` slots let 4–6 instances fit comfortably on one line inside a ~255px card while still being easy to tap.

## Risks / Trade-offs

- **Opening the inline "Move day" popover expands the height of its row** → Mitigation: Acceptable for a compact grid; using `align-items: start` on `.list` (or keeping stretch with `margin-top: auto`) prevents adjacent cards' content from awkwardly stretching. Using `align-items: start` keeps non-active cards compact when one card's popover is open.
- **Wider container makes `VisualSummary` slightly wider** → Mitigation: `VisualSummary` already uses flexbox with `flex: 1` on the heatmap block, so it scales gracefully up to `1120px` without layout breakage.
