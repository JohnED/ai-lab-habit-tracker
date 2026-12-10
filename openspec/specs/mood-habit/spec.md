# mood-habit Specification

## Purpose

Automatically maintains an always-active everyday Mood Habit whose read-only completion slots, streaks, and earn-only Shield milestones stay synchronized with recorded mood entries for each local date without cross-day carry-over.

## Requirements

### Requirement: Automatically Added Always-Active Mood Habit
The system SHALL automatically ensure a built-in everyday Mood Habit (`Log Mood`, default daily minimum `1`, default category `Mental Well-being`) is present and active on every load, allowing users to edit only its daily minimum target (`>= 1`, preserving historic records), category, and optional note while prohibiting deleting, pausing, ending, skipping, moving, renaming, or changing its weekdays.

#### Scenario: Auto-seed Mood Habit with default minimum of 1
- **WHEN** the application loads for a new or existing user without a Mood Habit record
- **THEN** the built-in Mood Habit (`Log Mood`) is automatically present on the active everyday schedule with a default daily minimum of `1`

#### Scenario: Edit minimum daily moods while preserving historical records
- **GIVEN** the Mood Habit had a daily minimum of `1` on past dates
- **WHEN** the user edits the Mood Habit's minimum daily moods from `1` to `3`
- **THEN** current and upcoming days require `3` moods (`3` slots) while historic completion counts and prior daily targets remain untouched

#### Scenario: Prevent deleting, pausing, ending, or skipping the Mood Habit
- **WHEN** the user views or edits the Mood Habit card
- **THEN** controls to delete, pause, end, skip, move day, rename, or change weekdays are unavailable and those actions are rejected

### Requirement: Mood-Driven Read-Only Completions Without Carry-Over
The system SHALL automatically mark one Mood Habit slot complete per mood entry logged on that entry's local date up to that day's configured minimum target, ignoring additional moods over the minimum, never carrying moods across adjacent days, immediately removing recognition when a mood entry is deleted, and keeping slots read-only against manual toggling.

#### Scenario: Recording a mood auto-completes one Mood Habit slot
- **WHEN** the user records a mood entry on Today
- **THEN** one slot on Today's Mood Habit card is automatically marked complete without manual toggling

#### Scenario: Cap recognized moods at the configured daily minimum
- **GIVEN** the Mood Habit's daily minimum target is `2`
- **WHEN** the user records `3` mood entries on Today
- **THEN** the Mood Habit displays `2 / 2` completed and does not record the extra mood beyond `2`

#### Scenario: Moods do not carry over across days
- **GIVEN** the Mood Habit's daily minimum target is `1` and the user recorded `2` moods yesterday and `0` moods today
- **WHEN** the user views Today and Yesterday on the board
- **THEN** Yesterday shows `1 / 1` and Today shows `0 / 1` without surplus moods carrying forward or backward

#### Scenario: Deleting a mood removes recognition from the Mood Habit card
- **GIVEN** the Mood Habit's daily minimum target is `2` and the user recorded `2` moods today (`2 / 2`)
- **WHEN** the user deletes one of today's mood entries
- **THEN** Today's Mood Habit card updates to `1 / 2` and daily progress, heatmap shading, and streaks recalculate

#### Scenario: Surplus deletion keeps Mood Habit full while remaining moods meet minimum
- **GIVEN** the Mood Habit's daily minimum target is `2` and the user recorded `3` moods today (`2 / 2`)
- **WHEN** the user deletes one of today's mood entries so `2` remain
- **THEN** Today's Mood Habit card remains `2 / 2` complete

#### Scenario: Prevent manual toggling of Mood Habit slots
- **WHEN** the user views or attempts to toggle a check-off slot on the Mood Habit card
- **THEN** the slot is read-only and cannot be manually checked or unchecked

### Requirement: Mood Habit Streaks and Earn-Only Shield Participation
The system SHALL increment the Mood Habit's streak only on scheduled days where all required daily moods (`default 1` or the configured minimum) are recorded, SHALL award qualifying streak milestones toward earning central Shields, and SHALL NOT consume central Shields on missed past days (resetting the streak to `0` instead).

#### Scenario: Maintain streak and earn Shield milestone when daily minimum is met
- **GIVEN** the Mood Habit's daily minimum is `2` and the user records at least `2` moods on consecutive days
- **WHEN** streak and Shield evaluation runs
- **THEN** the Mood Habit displays its consecutive-day streak badge and contributes qualifying milestones toward earning central Shields

#### Scenario: Reset streak without spending a central Shield on a missed past day
- **GIVEN** the Mood Habit has an active streak and at least `1` Shield is available in the central pool
- **WHEN** a past day ends with fewer recorded moods than that day's minimum target
- **THEN** the Mood Habit's streak resets to `0` without deducting any Shield from the central pool
