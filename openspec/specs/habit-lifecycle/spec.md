# habit-lifecycle Specification
## Purpose

Allows users to pause (open-ended or until an optional resume date), end, and restart habits while keeping historical check-offs and heatmap records intact and excluding inactive dates from active scheduling.

## Requirements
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

### Requirement: Resume or restart an inactive habit
The system SHALL allow the user to resume a paused habit or restart an ended habit effective from the current local date, restoring its recurring schedule going forward while keeping all past check-offs and inactive-period neutrality intact.

#### Scenario: Resume a paused habit early
- **WHEN** a habit is paused (open-ended or with a future resume date) and the user activates `Resume`
- **THEN** the habit immediately returns to active scheduling from Today onward, while earlier paused days remain neutral rather than missed on the heatmap

#### Scenario: Restart an ended habit
- **WHEN** a habit is ended and the user activates `Restart`
- **THEN** the habit immediately returns to active scheduling from Today onward with its previous check-offs and history intact

### Requirement: Paused and ended habits drawer and heatmap access
The system SHALL exclude paused and ended habits from the active day board and regular off-schedule drawer on inactive dates, SHALL display them in a collapsible `Paused & Ended habits` drawer below the day board with quick `Resume`/`Restart` and `Edit` controls, and SHALL keep them selectable in the 12-week heatmap filter.

#### Scenario: View and manage inactive habits in the collapsible drawer
- **WHEN** at least one habit is paused or ended on the current date
- **THEN** a collapsible `Paused & Ended habits` drawer appears below the day board showing each inactive habit's name, status (`Paused`, `Paused until <date>`, or `Ended`), and quick `Resume`/`Restart` and `Edit` controls

#### Scenario: Inactive days appear neutral on the heatmap
- **WHEN** a habit is paused or ended on a given date
- **THEN** that date does not count toward the daily scheduled denominator and appears in the neutral unscheduled state when the heatmap is filtered to that habit

#### Scenario: Inspect an ended habit's history in the heatmap filter
- **WHEN** a habit is ended and the user selects it in the heatmap filter dropdown
- **THEN** the heatmap displays all of the habit's past active completions before the end date and renders dates from the end date onward as neutral

### Requirement: Backward-compatible lifecycle persistence
The system SHALL persist habit pause and end periods in the authenticated user's Supabase Postgres `habits` table (with a browser `localStorage` read cache) across page reloads and devices and SHALL load previously saved habits without lifecycle fields as active.

#### Scenario: Reload preserves paused and ended states
- **WHEN** the user pauses one habit with a resume date, ends another habit, and reloads the page
- **THEN** both habits retain their paused/ended statuses, resume dates, and historical completions
