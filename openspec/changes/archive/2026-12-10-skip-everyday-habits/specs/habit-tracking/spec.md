## MODIFIED Requirements

### Requirement: Move a scheduled occurrence forward or backward
The system SHALL allow the user to move a habit's occurrence from a scheduled date to an unscheduled target date, marking the source date as skipped and the target date as added without altering the recurring weekday schedule. The "Move day" control MUST only be shown for habits scheduled on specific days of the week (`weekdays.length < 7`), and MUST NOT be shown for everyday habits (`weekdays.length === 7`).

#### Scenario: Move a Wednesday occurrence forward to Thursday
- **WHEN** "Run" is scheduled for Monday, Wednesday, and Friday and the user moves Wednesday's occurrence to Thursday
- **THEN** "Run" no longer appears as scheduled or missed on Wednesday, appears with its checkable slots on Thursday, and retains Monday and Friday as scheduled

#### Scenario: Move a Friday occurrence backward to Thursday
- **WHEN** "Run" is scheduled for Monday, Wednesday, and Friday and the user moves Friday's occurrence backward to Thursday
- **THEN** "Run" no longer appears as scheduled or missed on Friday and appears with its checkable slots on Thursday

#### Scenario: Restrict move target to unscheduled days
- **WHEN** the user chooses a move target date on which the habit is already scheduled
- **THEN** the system prevents stacking duplicate occurrences on that date and indicates the date is already scheduled

#### Scenario: Hide Move day for everyday habits
- **GIVEN** a habit is scheduled every day (all 7 weekdays)
- **WHEN** the user views the habit card on a scheduled day
- **THEN** the "Move day" control is not shown and the "Skip" control is shown instead

## ADDED Requirements

### Requirement: Skip an everyday habit with optional Shield protection
The system SHALL allow the user to skip an everyday habit (`weekdays.length === 7`) for a specific date after confirmation, optionally spending 1 central Shield to protect an active streak, moving the habit into a collapsible "Skipped" section for that day, and allowing the user to restore it to its original position (returning the Shield if one was used).

#### Scenario: Skip an everyday habit using a Shield to preserve its streak
- **GIVEN** an everyday habit has an active streak (`>= 1`) and the central Shield pool has at least 1 Shield available
- **WHEN** the user clicks "Skip" on that habit, views the confirmation prompt, and chooses to skip using a Shield
- **THEN** the habit is removed from the main board for that day and appears in the collapsible "Skipped" section at the bottom of the page with a Shielded indicator
- **AND** 1 Shield is deducted from the central pool, the habit's streak is preserved, and the change persists in `localStorage`

#### Scenario: Skip an everyday habit without using a Shield
- **GIVEN** an everyday habit is scheduled on the selected day
- **WHEN** the user clicks "Skip" and confirms skipping without a Shield
- **THEN** the habit is removed from the main board for that day and appears in the collapsible "Skipped" section
- **AND** no Shield is deducted from the central pool and the habit's streak resets to 0 for that day

#### Scenario: Restore a skipped habit to its original position and return any used Shield
- **GIVEN** an everyday habit was skipped for the selected day (with or without a Shield) and appears in the collapsible "Skipped" section
- **WHEN** the user restores the habit from the "Skipped" section
- **THEN** the habit returns to the main board in its exact original card position
- **AND** if a Shield was used for that skip, the Shield is returned to the central pool

#### Scenario: Skipped habits appear in their original position on other days
- **GIVEN** an everyday habit was skipped on one date
- **WHEN** the user navigates to the next scheduled day
- **THEN** the habit appears on the main board in its original card position
