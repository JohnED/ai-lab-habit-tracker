# habit-tracking Specification
## Purpose

Defines personal habit management, multi-instance daily check-offs, flexible schedule overrides, visual progress and heatmap displays, and single-browser persistence for the habit tracker.

## Requirements
### Requirement: Habit creation with daily frequency and weekday schedule
The system SHALL allow the user to create a habit with a non-empty name, a positive integer daily target count (`N >= 1`), and a recurring schedule of either every day or one or more selected days of the week.

#### Scenario: Create a multi-instance daily habit
- **WHEN** the user submits a new habit named "Drink Water" with a daily target of `4` and schedule set to every day
- **THEN** the system creates the habit, records its creation date, and displays it on scheduled days with `4` checkable slots

#### Scenario: Create a specific-weekday habit
- **WHEN** the user submits a new habit named "Run" with a daily target of `1` and schedule set to Monday, Wednesday, and Friday
- **THEN** the system creates the habit and schedules it only on Mondays, Wednesdays, and Fridays

#### Scenario: Reject invalid habit input
- **WHEN** the user attempts to submit a habit with a blank name, a daily target less than `1`, or zero selected weekdays
- **THEN** the system prevents creation and displays a validation message

### Requirement: Habit editing and deletion
The system SHALL allow the user to edit an existing habit's name, daily target count, or recurring weekday schedule, and to delete an existing habit after confirmation.

#### Scenario: Edit a habit's daily target
- **WHEN** the user updates an existing habit's daily target from `2` to `3`
- **THEN** the system updates the habit and displays `3` checkable slots on active scheduled days while preserving recorded completions up to the new target

#### Scenario: Delete a habit with confirmation
- **WHEN** the user initiates deletion of a habit and confirms the prompt
- **THEN** the system removes the habit and its associated daily logs and overrides from the tracker

### Requirement: Multi-instance daily check-off slots
The system SHALL render one individually checkable slot for each unit of a habit's daily target (`N`) on every day the habit is active, and SHALL allow toggling slots between checked and unchecked states.

#### Scenario: Check off instances for a 4x/day habit
- **WHEN** the user checks two of the four slots for a `4x/day` habit on the selected day
- **THEN** two slots appear completed, two remain incomplete, and the habit shows `2 / 4` progress

#### Scenario: Uncheck a completed instance
- **WHEN** the user clicks an already completed slot for a habit
- **THEN** the slot toggles back to incomplete and the habit's completed count decreases by `1`

### Requirement: Date navigation and backfilling
The system SHALL default to the current local date on load and SHALL allow navigating to previous dates (up to the current date) via previous/next/today controls or by selecting a day on the history heatmap to inspect or backfill check-offs.

#### Scenario: Navigate to yesterday to backfill a missed check-off
- **WHEN** the user navigates from Today to the previous day and checks off a scheduled habit slot
- **THEN** the completion is saved for that past date and reflected in the history heatmap

#### Scenario: Prevent navigating past Today
- **WHEN** the user is viewing Today
- **THEN** the next-day control is disabled so future dates cannot be checked off ahead of time

### Requirement: Move a scheduled occurrence forward or backward
The system SHALL allow the user to move a habit's occurrence from a scheduled date to an unscheduled target date, marking the source date as skipped and the target date as added without altering the recurring weekday schedule.

#### Scenario: Move a Wednesday occurrence forward to Thursday
- **WHEN** "Run" is scheduled for Monday, Wednesday, and Friday and the user moves Wednesday's occurrence to Thursday
- **THEN** "Run" no longer appears as scheduled or missed on Wednesday, appears with its checkable slots on Thursday, and retains Monday and Friday as scheduled

#### Scenario: Move a Friday occurrence backward to Thursday
- **WHEN** "Run" is scheduled for Monday, Wednesday, and Friday and the user moves Friday's occurrence backward to Thursday
- **THEN** "Run" no longer appears as scheduled or missed on Friday and appears with its checkable slots on Thursday

#### Scenario: Restrict move target to unscheduled days
- **WHEN** the user chooses a move target date on which the habit is already scheduled
- **THEN** the system prevents stacking duplicate occurrences on that date and indicates the date is already scheduled

### Requirement: Add an extra bonus occurrence on an unscheduled day
The system SHALL allow the user to add an unscheduled habit as a bonus occurrence for a specific date without modifying its recurring weekday schedule, and to remove an added bonus occurrence for that date.

#### Scenario: Add a fourth running day as a bonus occurrence
- **WHEN** "Run" is scheduled for Monday, Wednesday, and Friday and the user views Saturday, opens the off-schedule habits list, and adds "Run" for that day
- **THEN** "Run" appears in Saturday's active list with its checkable slots and Monday, Wednesday, and Friday remain unchanged

#### Scenario: Remove an added bonus occurrence
- **WHEN** the user removes a bonus occurrence from an unscheduled date
- **THEN** the habit returns to the off-schedule list for that date

### Requirement: Visual daily progress and history heatmap
The system SHALL display a visual progress summary for the selected day alongside a multi-week calendar heatmap shaded by daily completion ratio, filterable between all habits and any individual habit.

#### Scenario: Shade heatmap days by completion percentage
- **WHEN** the user completes `2` of `4` total scheduled instances on Day A and `4` of `4` on Day B
- **THEN** the heatmap renders Day A with partial-completion shading, Day B with full-completion shading, and shows exact counts on hover/focus

#### Scenario: Exclude days before habit creation or with no scheduled habits
- **WHEN** a habit was created today
- **THEN** earlier dates on the heatmap with no active scheduled habits appear in a neutral unscheduled state rather than as missed days

#### Scenario: Filter heatmap by a single habit
- **WHEN** the user selects a specific habit in the heatmap filter
- **THEN** the heatmap updates to reflect completion ratios and scheduled/unscheduled states for that habit alone

### Requirement: Single-browser persistence
The system SHALL persist all created habits, per-date schedule overrides, and daily instance completions across page reloads within the same browser.

#### Scenario: Reload preserves habits and check-offs
- **WHEN** the user creates a habit, checks off two instances, and reloads the browser page
- **THEN** the habit, its checked slots, and its visual history remain intact
