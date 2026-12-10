# habit-board-layout Specification
## Purpose

Defines a responsive multi-column grid layout and compact card styling for scheduled habits on the day check-off board so multiple habits can sit side by side without sacrificing usability.

## Requirements

### Requirement: Responsive multi-column habit card grid
The system SHALL display scheduled habit cards on the day check-off board in a responsive grid that fits 4 cards per row on wide screens, 3 cards per row on medium screens, and gracefully steps down to 2 or 1 column on narrow and mobile viewports.

#### Scenario: Four cards per row on wide viewports
- **WHEN** the user views the day board on a wide desktop viewport (`>= 960px`) with four or more scheduled habits
- **THEN** up to four habit cards are arranged side by side per row

#### Scenario: Three cards per row on medium viewports
- **WHEN** the user views the day board on a medium viewport (`>= 680px` and `< 960px`)
- **THEN** up to three habit cards are arranged side by side per row

#### Scenario: Two or one column on narrow viewports
- **WHEN** the user views the day board on a narrow or mobile viewport (`< 680px`)
- **THEN** habit cards stack into two columns on small screens and a single column on narrow phones without horizontal page overflow

### Requirement: Compact habit card layout and controls
The system SHALL size habit cards compactly so habit titles, completion counters, multi-instance checkable slots, badges, and row actions remain legible, aligned, and interactive within a narrow grid column.

#### Scenario: Multi-instance slots wrap cleanly inside a compact card
- **WHEN** a habit with a daily target of `4` or more slots is rendered inside a grid column
- **THEN** all checkable slots remain visible and clickable without overflowing the card boundary

#### Scenario: Move-day popover remains usable inside a compact card
- **WHEN** the user opens "Move day" on a compact set-day habit card or "Skip" on a compact everyday habit card
- **THEN** the inline popover controls, confirmation or validation message, and action buttons fit inside the card without clipping or horizontal overflow
