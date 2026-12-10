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
- **THEN** the system updates the habit's daily target for current and upcoming days (`3` checkable slots) while preserving all existing historic completion records and their prior targets unchanged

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

### Requirement: Adjust Daily Target Without Altering Historic Records
The application MUST allow a user to increase or decrease a habit's times per day without modifying or deleting existing historic completion records.

#### Scenario: Increase times per day preserves past records
- **GIVEN** a habit has historic completion records from previous days with a prior daily target
- **WHEN** the user increases the habit's times per day
- **THEN** the habit's daily target updates for current/upcoming tracking
- **AND** existing historic completion records remain unchanged

#### Scenario: Decrease times per day preserves past completion counts
- **GIVEN** a habit has a historic day where the user completed it 3 times
- **WHEN** the user decreases the habit's times per day (for example, to 2 or 1)
- **THEN** the existing historic record of 3 completions on that past date is preserved without deletion or retroactive mutation

### Requirement: View and Manage Habits on Future Days
The application MUST allow the user to view and manage habits for a selected future date (or next day) while keeping existing historical records intact.

#### Scenario: Navigate to a future day and review habits
- **GIVEN** the user is viewing habits for the current day
- **WHEN** the user selects the next day (or a target future date within the supported range)
- **THEN** the view updates to show the habits scheduled/applicable for that selected date and clearly indicates which date is being viewed

#### Scenario: Add or edit a habit on a selected future date
- **GIVEN** the user is viewing a selected future date
- **WHEN** the user adds a new habit or edits an existing habit's details/target on that date
- **THEN** the change is reflected for that date and persisted in `localStorage` without altering past dates' records

#### Scenario: Move a habit to another day
- **GIVEN** a habit is present on a target date (such as tomorrow or a selected future day)
- **WHEN** the user moves the habit to another target date
- **THEN** the habit is removed from the original date's schedule/list for that day and appears on the destination date without affecting prior historical records

### Requirement: Date navigation, backfilling, and bounded future planning
The system SHALL default to the current local date on load and SHALL allow navigating to previous dates to inspect or backfill check-offs, and to future dates up to 30 days ahead of Today to review and plan habits, via previous/next/today controls or by selecting a day on the history heatmap. Check-off slots SHALL remain disabled on future dates so future occurrences cannot be checked off ahead of time.

#### Scenario: Navigate to yesterday to backfill a missed check-off
- **WHEN** the user navigates from Today to the previous day and checks off a scheduled habit slot
- **THEN** the completion is saved for that past date and reflected in the history heatmap

#### Scenario: Navigate up to 30 days ahead of Today without allowing early check-offs
- **WHEN** the user navigates forward from Today to a future date within 30 days ahead
- **THEN** the selected future date is clearly indicated, the `Today` control returns to Today, `Next >` disables at 30 days ahead, and check-off slots on future dates are disabled while planning actions (add, edit, move, bonus day) remain available

### Requirement: Per-Habit Streak Badges

The application MUST compute and display a streak badge on each habit card representing its current streak of consecutive scheduled days completed at its full daily target.

#### Scenario: Display streak badge after full completions
- **GIVEN** a habit is scheduled and the user logs all required completions (`completed >= target`) for one or more consecutive scheduled days
- **WHEN** the user views the habit card
- **THEN** the card displays a streak badge reflecting the current consecutive full-completion day count
- **AND** off-schedule days, paused days, and moved-out days do not break the streak

#### Scenario: Lose streak badge when a scheduled day is missed without a Shield
- **GIVEN** a habit has an active streak badge and 0 Shields are available in the central pool
- **WHEN** a scheduled day before Today ends with fewer completions than that day's target
- **THEN** the habit's streak resets to 0 and the streak badge is no longer shown

### Requirement: Habit Shields (Earned Freeze & Auto-Deduction)

The application MUST maintain a centrally held pool of Shields (capped at 8) persisted in `localStorage`, earning 1 central Shield for every 2 qualifying habit streak milestones (where a habit reaches a multiple of `SHIELD_EARN_STREAK_DAYS` consecutive scheduled full-target days, configurable via `SHIELD_MILESTONES_PER_SHIELD = 2`) and automatically consuming Shields to protect active streaks when a scheduled day is missed.

#### Scenario: Earn a shield after consecutive full completions
- **GIVEN** the central Shield pool holds fewer than the maximum 8 Shields
- **WHEN** 2 qualifying habit streak milestones are reached (for example, 2 habits each completing `SHIELD_EARN_STREAK_DAYS` consecutive scheduled days at full target)
- **THEN** the central Shield count increases by 1 (up to the maximum cap of 8) and persists in `localStorage`

#### Scenario: Partial milestone pairs do not award an extra Shield until the next pair completes
- **GIVEN** the central Shield pool starts at 0 Shields
- **WHEN** 3 habits reach `SHIELD_EARN_STREAK_DAYS` consecutive scheduled full-target days
- **THEN** the central Shield count is 1 (with 1 qualifying milestone carried toward the next Shield)
- **AND** when a 4th qualifying habit streak milestone is reached, the central Shield count increases to 2

#### Scenario: Automatic deduction protects a missed day
- **GIVEN** the central Shield pool has at least 1 Shield available and a habit has an active streak of at least 1 day
- **WHEN** a scheduled day before Today ends with incomplete progress (`completed < target`) for that habit
- **THEN** 1 Shield is automatically deducted from the central pool, the missed day is marked as shield-protected, the habit retains its streak badge, and existing completion history is not altered

#### Scenario: Prioritize longest active streak when multiple habits miss the same day
- **GIVEN** multiple habits with active streaks miss the same past scheduled day and fewer Shields remain than missed habits
- **WHEN** automatic Shield deduction runs for that day
- **THEN** Shields are assigned to the habits with the longest active streak first (breaking ties by card display order), and unprotected habits reset their streak to 0

#### Scenario: Do not spend a Shield on a habit without an active streak
- **GIVEN** the central Shield pool has at least 1 Shield available and a habit currently has a 0-day streak
- **WHEN** a scheduled day before Today ends with incomplete progress for that habit
- **THEN** no Shield is deducted for that habit

#### Scenario: Respect maximum Shield cap
- **GIVEN** the central Shield pool already holds the maximum 8 Shields
- **WHEN** additional pairs of qualifying habit streak milestones are completed
- **THEN** the central Shield count remains at 8 without exceeding the cap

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
