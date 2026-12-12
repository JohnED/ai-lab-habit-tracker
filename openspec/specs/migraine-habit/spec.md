# migraine-habit Specification

## Purpose

Automatically maintains an always-active everyday Migraine Habit whose read-only completion slots, streaks, and earn-only Shield milestones stay synchronized with completed migraine tracker entries for each local date without cross-day carry-over.

## Requirements

### Requirement: Automatically Added Always-Active Migraine Habit
The system SHALL automatically ensure a built-in everyday Migraine Habit (`Log Migraine`, default daily minimum `1`, default category `Health`) is present and active on every load, allowing users to edit only its daily minimum target (`>= 1`, keeping historic completion counts and prior daily targets untouched), category, and optional note while prohibiting deleting, pausing, ending, skipping, moving, renaming, or changing its weekdays.

#### Scenario: Auto-seed Migraine Habit with default minimum of 1
- **WHEN** the application loads for a new or existing user without a Migraine Habit record
- **THEN** the built-in Migraine Habit (`Log Migraine`) is automatically present on the active everyday schedule under `Health` with a default daily minimum of `1`

#### Scenario: Edit minimum daily migraine check-ins while preserving historical records
- **GIVEN** the Migraine Habit had a daily minimum of `1` on past dates
- **WHEN** the user edits the Migraine Habit's daily minimum from `1` to `2`
- **THEN** current and upcoming days require `2` migraine check-ins (`2` slots) while historic completion counts and prior daily targets remain untouched

#### Scenario: Prevent deleting, pausing, ending, skipping, or moving the Migraine Habit
- **WHEN** the user views or edits the Migraine Habit card
- **THEN** controls to delete, pause, end, skip, move day, rename, or change weekdays are unavailable and those actions are rejected

### Requirement: Migraine-Tracker-Driven Read-Only Completions Without Carry-Over
The system SHALL automatically mark one Migraine Habit slot complete per migraine check-in (`No`, `Cusp`, or `Yes`) recorded on that entry's local date up to that day's configured daily target, capping surplus check-ins at `target / target`, never carrying check-ins across adjacent days, recalculating immediately on addition or deletion without altering other dates' records, and keeping slots read-only against manual toggling.

#### Scenario: Completing a migraine check-in auto-completes one Migraine Habit slot
- **WHEN** the user submits a migraine check-in (`No`, `Cusp`, or `Yes`) on Today or a past date
- **THEN** one slot on that date's Migraine Habit card is automatically marked complete without manual toggling

#### Scenario: Cap recognized check-ins at the configured daily target
- **GIVEN** the Migraine Habit's daily minimum target is `2`
- **WHEN** the user records `3` migraine check-ins on the same local date
- **THEN** the Migraine Habit displays `2 / 2` completed and does not count the surplus check-in beyond `2`

#### Scenario: Migraine check-ins do not carry over across days
- **GIVEN** the Migraine Habit's daily minimum target is `1` and the user recorded `2` check-ins yesterday and `0` check-ins today
- **WHEN** the user views Today and Yesterday on the board
- **THEN** Yesterday shows `1 / 1` and Today shows `0 / 1` without surplus check-ins carrying forward or backward

#### Scenario: Deleting a migraine check-in updates the Migraine Habit card without altering other dates
- **GIVEN** the Migraine Habit's daily minimum target is `2` and the user recorded `2` check-ins on a date (`2 / 2`)
- **WHEN** the user deletes one of that date's migraine entries
- **THEN** that date's Migraine Habit card updates to `1 / 2`, daily progress, heatmap shading, and streaks recalculate, and other dates' historical records remain untouched

#### Scenario: Surplus deletion keeps Migraine Habit complete while remaining entries meet target
- **GIVEN** the Migraine Habit's daily minimum target is `2` and the user recorded `3` check-ins on Today (`2 / 2`)
- **WHEN** the user deletes one of Today's migraine entries so `2` remain
- **THEN** Today's Migraine Habit card remains `2 / 2` complete

#### Scenario: Prevent manual toggling of Migraine Habit slots
- **WHEN** the user views or attempts to toggle a check-off slot on the Migraine Habit card
- **THEN** the slot is read-only and cannot be manually checked or unchecked

### Requirement: Migraine Habit Streaks and Earn-Only Shield Participation
The system SHALL increment the Migraine Habit's streak only on scheduled days where all required daily check-ins (`completed >= target`) are recorded, SHALL award qualifying streak milestones toward earning central Shields, and SHALL NOT consume central Shields on missed past days (resetting the streak to `0` while leaving historical completion records untouched).

#### Scenario: Maintain streak and earn Shield milestone when daily minimum is met
- **GIVEN** the Migraine Habit's daily minimum is `1` and the user records at least `1` migraine check-in on consecutive days
- **WHEN** streak and Shield evaluation runs
- **THEN** the Migraine Habit displays its consecutive-day streak badge and contributes qualifying milestones toward earning central Shields

#### Scenario: Reset streak without spending a central Shield on a missed past day
- **GIVEN** the Migraine Habit has an active streak and at least `1` Shield is available in the central pool
- **WHEN** a past day ends with fewer recorded migraine check-ins than that day's minimum target
- **THEN** the Migraine Habit's streak resets to `0` without deducting any Shield from the central pool and all historical completion records remain untouched
