# migraine-tracking Delta Specification

## RENAMED Requirements

- FROM: `### Requirement: Two 30-Day Trend Maps for Migraines and Sumatriptan Intake`
- TO: `### Requirement: Two 30-Day Trend Maps for Migraines and Pain Medications`

## MODIFIED Requirements

### Requirement: Three-State Head and Migraine Check-In with Conditional Inputs
The system SHALL present head/eyestrain check-ins separately from pain medication recording with three status choices (`No`, `Cusp`, and `Yes`), allowing an optional note on `No`, requiring a non-empty onset note on `Cusp`, and requiring a selection on an ordered `1` to `10` pain scale (with an optional onset note) on `Yes`.

#### Scenario: Log a clear day with No and an optional note
- **WHEN** the user selects `No` and submits the migraine check-in with or without a note
- **THEN** the system saves the entry with status `No`, no pain score, and no episode timeframe, without displaying pain scale, timeframe, or medication inputs

#### Scenario: Require a non-empty onset note when logging Cusp
- **WHEN** the user selects `Cusp` and attempts to submit with a blank or whitespace-only onset note
- **THEN** the system blocks submission and displays a validation message requiring a note

#### Scenario: Log Cusp with an onset note without medication controls inside the migraine form
- **WHEN** the user selects `Cusp`, enters a non-empty onset note, and submits
- **THEN** the system saves the entry with status `Cusp` and the trimmed onset note without displaying pain medication controls inside the migraine check-in form

#### Scenario: Require a 1 to 10 pain scale selection when logging Yes
- **WHEN** the user selects `Yes`
- **THEN** the system presents an ordered `1` to `10` pain scale (`1` Mild through `10` Incapacitating) with an optional onset note input and blocks submission with a validation message if no pain score is selected

#### Scenario: Log Yes with a pain score and optional onset note
- **WHEN** the user selects `Yes`, chooses a pain score from `1` to `10`, optionally enters an onset note, and submits
- **THEN** the system saves the entry with status `Yes`, the chosen pain score, and any entered onset note

### Requirement: Two 30-Day Trend Maps for Migraines and Pain Medications
The system SHALL display two interactive 30-day trend strips in the visual summary area—one for Migraines & Intensity (daily peak severity across overlapped days with a distinct calm marker for logged `No` days) and one for Pain Medications Taken (all acute pain-medication days, daily summaries, and Sumatriptan `> 200mg` highlighting owned by `pain-medication-tracking`).

#### Scenario: Display 30-day Migraines and Intensity trend using daily peak severity
- **GIVEN** past 30 days include an unlogged day, a day logged `No`, a day logged `Cusp`, and a day with both `No` and `Yes` (pain `8`)
- **WHEN** the user views the `Last 30 days migraines & intensity` strip
- **THEN** the unlogged day shows a neutral empty stub, the `No` day shows a distinct calm clear-day marker, the `Cusp` day shows a cusp indicator, the mixed day plots peak intensity `Yes (8 / 10)`, and clicking any day selects that date

#### Scenario: Reflect overnight episodes across overlapped days on the Migraine trend strip
- **GIVEN** a `Yes` (pain `7`) episode started on Tuesday at `19:00` and ended on Wednesday at `10:30`
- **WHEN** the user views the 30-day Migraines & Intensity strip
- **THEN** both Tuesday and Wednesday reflect the pain `7` migraine unless a higher-severity entry is logged on either day

#### Scenario: Display 30-day Sumatriptan trend and highlight days exceeding 200mg in red
- **GIVEN** standalone medication records include `100mg` Sumatriptan on Day A, `200mg` Sumatriptan on Day B, and `250mg` Sumatriptan on Day C
- **WHEN** the user views the 30-day Pain Medications trend strip
- **THEN** highlighting follows the Sumatriptan `> 200mg` rule in `pain-medication-tracking`

#### Scenario: Display 30-day Pain Medications trend across mixed non-triptan and triptan medications
- **GIVEN** Day A has `2` tablets of `Paracetamol 500mg` and Day B has `1` tablet of `Co-codamol 30mg/500mg`
- **WHEN** the user views the 30-day Pain Medications trend strip
- **THEN** both Day A and Day B render as logged medication days with accessible medication and tablet summaries

### Requirement: Inline Migraine Note Display Shows Only the Last Note of the Selected Day
The system SHALL display only the most recent note taken on the selected day within the Migraine tracker section's inline note area, while preserving all migraine onset and end notes for the day in Supabase Postgres (with a `localStorage` read cache) and displaying the full newest-first history in the bottom Journal section.

#### Scenario: Multiple migraine notes taken on the same day
- **GIVEN** the user logs migraine entries with notes at 09:00 and 16:30 on the same day
- **WHEN** the user views the inline note area in the Migraine tracker section for that day
- **THEN** only the 16:30 note (the last note taken that day) is displayed inline in the Migraine section
- **AND** all notes remain persisted and visible newest-first in the bottom Journal section

#### Scenario: Selected day has no migraine notes
- **GIVEN** the Migraine tracker has check-ins for the selected day without any notes attached (and a previous day had a migraine note)
- **WHEN** the user views the Migraine tracker's inline note area for the selected day
- **THEN** no previous day's note leaks into the selected day's view and the inline note area shows its empty/add-note state
