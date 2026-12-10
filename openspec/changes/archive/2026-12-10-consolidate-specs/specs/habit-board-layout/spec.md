## MODIFIED Requirements

### Requirement: Compact habit card layout and controls
The system SHALL size habit cards compactly so habit titles, completion counters, multi-instance checkable slots, badges, and row actions remain legible, aligned, and interactive within a narrow grid column.

#### Scenario: Multi-instance slots wrap cleanly inside a compact card
- **WHEN** a habit with a daily target of `4` or more slots is rendered inside a grid column
- **THEN** all checkable slots remain visible and clickable without overflowing the card boundary

#### Scenario: Move-day popover remains usable inside a compact card
- **WHEN** the user opens "Move day" on a compact set-day habit card or "Skip" on a compact everyday habit card
- **THEN** the inline popover controls, confirmation or validation message, and action buttons fit inside the card without clipping or horizontal overflow
