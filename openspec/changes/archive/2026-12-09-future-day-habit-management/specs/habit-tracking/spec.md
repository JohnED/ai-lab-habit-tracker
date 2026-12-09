# Spec Delta

## ADDED Requirements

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

## REMOVED Requirements

### Requirement: Date navigation and backfilling
**Reason**: Superseded by `Date navigation, backfilling, and bounded future planning`, which removes the "Prevent navigating past Today" navigation block in favor of bounded 30-day forward planning with disabled future check-off slots.
**Migration**: Use `Date navigation, backfilling, and bounded future planning` and `View and Manage Habits on Future Days`.
