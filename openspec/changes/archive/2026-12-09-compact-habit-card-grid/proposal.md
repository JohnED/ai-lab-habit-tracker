# Proposal

## Why

Each habit card currently spans the full width of the page in a single vertical stack, which pushes habits below the fold as soon as a user tracks more than a handful. Making habit cards more compact and arranging them in a responsive 3-to-4-column grid lets users see and check off their day at a glance.

## What Changes

- Widen the main application container so wide viewports comfortably fit 4 compact habit cards per row.
- Convert the scheduled habit list in the day board from a single-column flex stack into a responsive CSS Grid displaying 4 cards per row on wide screens, 3 on medium screens, and 2 or 1 on narrow/mobile screens.
- Tighten `HabitRow` card padding, typography, slot button size, and action spacing so cards stay readable and balanced at compact widths, while keeping the "Move day" date popover usable inside a narrower card.

## Capabilities

### New Capabilities
- `habit-board-layout`: Responsive multi-column grid layout and compact card presentation for scheduled habits on the day check-off board.

### Modified Capabilities
<!-- None: existing `habit-tracking` capability is currently in-flight in `habit-tracker-poc` and not yet archived to `openspec/specs/`. -->

## Impact

- **Tokens (`src/styles/tokens.css`)**: Increase `--max-width` from `880px` to `1120px` (or add a dedicated board max-width) so 4 compact cards fit comfortably without cramping.
- **Day board styles (`src/components/DayBoard.module.css`)**: Switch `.list` to a responsive CSS Grid (`repeat(4, minmax(0, 1fr))` on wide screens, `repeat(3, minmax(0, 1fr))` on medium, `repeat(2, minmax(0, 1fr))` on small, `1fr` on extra-narrow phones).
- **Habit card styles (`src/components/HabitRow.module.css`)**: Reduce card padding and slot dimensions, ensure long habit names wrap/truncate cleanly without breaking grid alignment, align actions cleanly at the bottom of equal-height cards, and constrain the inline Move-day popover width so it never overflows the card.
- **Tests**: Add/update component tests and verify build & visual layout across breakpoints.
