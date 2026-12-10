# Spec Delta

## MODIFIED Requirements

### Requirement: Pause a habit with optional resume date
The system SHALL allow the user to pause a standard active habit effective from the current local date (excluding always-active built-in habits such as the Mood Habit), either open-endedly (until manually resumed) or with an optional future resume date after which the habit automatically becomes active again.

#### Scenario: Pause a habit open-endedly
- **WHEN** the user pauses an active habit without entering a resume date
- **THEN** the habit is no longer scheduled on Today or subsequent days, appears in the Paused & Ended habits drawer with a `Paused` status, and retains all past check-offs prior to the pause date

#### Scenario: Pause a habit with a future resume date
- **WHEN** the user pauses an active habit with a resume date of `2026-12-20`
- **THEN** the habit is inactive from Today through `2026-12-19`, displays its scheduled resume date in the Paused & Ended drawer, and automatically resumes normal scheduling on `2026-12-20`

#### Scenario: Reject a non-future resume date when pausing
- **WHEN** the user enters a resume date that is on or before Today while pausing a habit
- **THEN** the system prevents the pause and displays a validation message

#### Scenario: Built-in Mood Habit cannot be paused
- **WHEN** the user opens edit controls for the built-in Mood Habit
- **THEN** the pause control is unavailable and pausing the Mood Habit is rejected

### Requirement: End a habit while preserving history
The system SHALL allow the user to end a standard active or paused habit effective from the current local date (excluding always-active built-in habits such as the Mood Habit), stopping future scheduling while keeping all past completions and heatmap history intact.

#### Scenario: End an active habit
- **WHEN** the user ends an active habit on Today
- **THEN** the habit is removed from Today's active board, appears in the Paused & Ended habits drawer with an `Ended` status, and all check-offs recorded before Today remain visible when viewing past dates or the heatmap

#### Scenario: Built-in Mood Habit cannot be ended
- **WHEN** the user opens edit controls for the built-in Mood Habit
- **THEN** the end control is unavailable and ending the Mood Habit is rejected
