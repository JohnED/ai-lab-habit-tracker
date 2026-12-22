# migraine-tracking Spec Delta

## ADDED Requirements

### Requirement: Inline Migraine Note Display Shows Only the Last Note of the Selected Day
The system SHALL display only the most recent note taken on the selected day within the Migraine tracker section's inline note area, while preserving all migraine onset and end notes for the day in browser storage and displaying the full newest-first history in the bottom Journal section.

#### Scenario: Multiple migraine notes taken on the same day
- **GIVEN** the user logs migraine entries with notes at 09:00 and 16:30 on the same day
- **WHEN** the user views the inline note area in the Migraine tracker section for that day
- **THEN** only the 16:30 note (the last note taken that day) is displayed inline in the Migraine section
- **AND** all notes remain persisted and visible newest-first in the bottom Journal section

#### Scenario: Selected day has no migraine notes
- **GIVEN** the Migraine tracker has check-ins for the selected day without any notes attached (and a previous day had a migraine note)
- **WHEN** the user views the Migraine tracker's inline note area for the selected day
- **THEN** no previous day's note leaks into the selected day's view and the inline note area shows its empty/add-note state
