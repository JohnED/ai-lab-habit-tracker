# stress-tracking Delta Specification

## MODIFIED Requirements

### Requirement: Inline Stress Note Display Shows Only the Last Note of the Selected Day
The system SHALL display only the most recent note taken on the selected day within each of the Work Stress and Home Stress inline note areas, while preserving all stress notes for the day in Supabase Postgres (with a `localStorage` read cache) and displaying the full newest-first history in the bottom Journal section.

#### Scenario: Multiple stress notes taken on the same day
- **GIVEN** the user logs three Work Stress entries with notes at 09:00, 13:00, and 18:00 on the same day
- **WHEN** the user views the inline note area in the Work Stress section for that day
- **THEN** only the 18:00 note (the last note taken that day) is displayed inline in the Work Stress section
- **AND** all three notes remain persisted and visible newest-first in the bottom Journal section

#### Scenario: Selected day has no stress notes in a domain
- **GIVEN** Home Stress has check-ins for the selected day without any notes attached (and a previous day had a Home Stress note)
- **WHEN** the user views the Home Stress inline note area for the selected day
- **THEN** no previous day's note leaks into the selected day's view and the inline note area shows its empty/add-note state
