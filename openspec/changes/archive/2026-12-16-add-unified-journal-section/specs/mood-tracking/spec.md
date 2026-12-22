# mood-tracking Spec Delta

## ADDED Requirements

### Requirement: Inline Mood Note Display Shows Only the Last Note of the Selected Day
The system SHALL display only the most recent note taken on the selected day within the Mood tracker section's inline note area, while preserving all mood notes for the day in browser storage and displaying the full newest-first history in the bottom Journal section.

#### Scenario: Multiple mood notes taken on the same day
- **GIVEN** the user logs three Mood entries with notes at 09:00, 13:00, and 18:00 on the same day
- **WHEN** the user views the inline note area in the Mood tracker section for that day
- **THEN** only the 18:00 note (the last note taken that day) is displayed inline in the Mood section
- **AND** all three notes remain persisted and visible newest-first in the bottom Journal section

#### Scenario: Selected day has no mood notes
- **GIVEN** the Mood tracker has check-ins for the selected day without any notes attached (and a previous day had a mood note)
- **WHEN** the user views the Mood tracker's inline note area for the selected day
- **THEN** no previous day's note leaks into the selected day's view and the inline note area shows its empty/add-note state

## MODIFIED Requirements

### Requirement: Heatmap-Ready Timestamp Storage and Client-Side Persistence
The system SHALL persist mood entries and notes in browser `localStorage` with graceful handling for missing or corrupted data, and SHALL store full timestamp metadata (including ISO timestamp, local date, day of week, and hour of day) on each entry to support a future day-of-week by hour-of-day mood heatmap without rendering the heatmap UI in this change.

#### Scenario: Store heatmap-compatible timestamp fields on entry creation
- **WHEN** a mood entry is created
- **THEN** the persisted record stores full timestamp metadata (including ISO timestamp, local `YYYY-MM-DD` date, day of week, and hour of day) so a future heatmap can aggregate by day of week and hour of day

#### Scenario: Recover gracefully from missing or corrupted localStorage data
- **GIVEN** browser `localStorage` has no saved mood data or contains malformed JSON or invalid mood records
- **WHEN** the application loads mood state
- **THEN** the system initializes cleanly to an empty or sanitized mood state without crashing

#### Scenario: Scope boundaries keep heatmap UI, full journaling UI, and backend out of scope
- **WHEN** the user interacts with the mood tracker
- **THEN** no day-of-week by hour-of-day mood heatmap component or multi-page journaling UI is rendered, and all persistence stays client-side in browser `localStorage` with no backend server, authentication, or live external AI API calls
