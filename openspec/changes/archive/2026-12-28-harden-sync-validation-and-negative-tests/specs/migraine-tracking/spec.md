# Spec Delta

## MODIFIED Requirements

### Requirement: Episode Timeframe Order and Additional Optional End Note
The system SHALL present `Cusp` and `Yes` timeframe fields ordered as `Start Time`, then optional `End Time`, then optional `End Date` (after `End Time`, up to `Today`, defaulting to the entry's date), SHALL mark entries with blank `End Time` as `Ongoing`, SHALL reject end timestamps earlier than start timestamps, and SHALL persist an additional optional End Note separately without overwriting the onset note.

#### Scenario: Present End Date after End Time in migraine recording
- **WHEN** the user selects `Cusp` or `Yes` in the migraine check-in form or opens an entry's inline editor
- **THEN** the timeframe controls appear in the order `Start Time`, then `End Time`, then `End Date`

#### Scenario: Log an ongoing episode by omitting End Time
- **WHEN** the user logs a `Cusp` or `Yes` entry with a `Start Time` and leaves `End Time` blank
- **THEN** the system saves the entry in the `Ongoing` state and displays an `Ongoing` indicator with controls to record an end time and optional end note later

#### Scenario: Record a resolved episode with Start Time, End Time, and additional optional End Note
- **WHEN** the user logs or edits a `Cusp` or `Yes` entry with `Start Time` `13:30`, `End Time` `17:45`, an onset note, and an additional optional End Note
- **THEN** the system saves both timestamps, displays duration (`4h 15m`), stores the onset note and End Note separately for inline editing and the bottom Journal section, and displays only the End Note inline on the Migraine card as that episode's latest note

#### Scenario: Reject an End Time earlier than Start Time
- **WHEN** the user enters an `End Date` and `End Time` earlier than the entry's `Start Date` and `Start Time`
- **THEN** the system rejects saving and displays a validation message

### Requirement: Inline Migraine Note Display Shows Only the Last Note of the Selected Day
The system SHALL select the single most recent migraine note on the selected day by episode wall-clock time (`endTime`/`startTime`, falling back to entry timestamps) and display only that note inline (`endNote` only when the winning resolved episode has both onset and end notes), while keeping all notes persisted, editable in inline editors, and visible newest-first in the bottom Journal section.

#### Scenario: Multiple migraine notes taken on the same day
- **GIVEN** the user logs migraine entries with notes at `09:00` and `16:30` on the same day (regardless of which entry was backfilled or edited more recently), or resolves the latest episode with both an onset note and an `endNote`
- **WHEN** the user views the inline note area in the Migraine tracker section for that day
- **THEN** only the single latest note by episode wall-clock time (`16:30`, or only the `endNote` when the latest episode has both onset and end notes) is displayed inline in the Migraine section
- **AND** all onset and end notes remain persisted, editable in the entry's inline editor, and visible newest-first in the bottom Journal section

#### Scenario: Selected day has no migraine notes
- **GIVEN** the Migraine tracker has check-ins for the selected day without any notes attached (and a previous day had a migraine note)
- **WHEN** the user views the Migraine tracker's inline note area for the selected day
- **THEN** no previous day's note leaks into the selected day's view and the inline note area shows its empty/add-note state
