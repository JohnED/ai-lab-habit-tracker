# migraine-tracking Specification

## Purpose

Defines head/eyestrain and migraine tracking across clear days, cusps, and full attacks with a 1-10 pain scale, episode timeframes with optional end notes and next-day ongoing follow-ups, separate pain medication tracking (`pain-medication-tracking`), and two 30-day visual trend strips.

## Requirements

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

### Requirement: Next-Day Automatic Follow-Up Prompt for Ongoing Episodes
The system SHALL automatically prompt the user whenever `Today` is later than the start date of an unresolved (`Ongoing`) `Cusp` or `Yes` entry, presenting `End Time`, `End Date` (after `End Time`), and an optional End Note to close the episode without overwriting its onset note, or allowing `Still ongoing` to dismiss for the current day/session.

#### Scenario: Prompt automatically on the next day for an ongoing episode
- **GIVEN** a `Yes` or `Cusp` entry started on a previous local date remains `Ongoing` with no `End Time`
- **WHEN** the user opens the application on a later local date or local midnight rolls over
- **THEN** the system automatically displays a follow-up prompt identifying the ongoing episode with `End Time` before `End Date` and an optional End Note field

#### Scenario: Resolve an ongoing episode with an optional End Note from the follow-up prompt
- **GIVEN** the next-day ongoing follow-up prompt is displayed for a prior day's entry that has an existing onset note
- **WHEN** the user enters a valid `End Time`, `End Date` (from the start date through `Today`), and an optional End Note and confirms
- **THEN** the entry updates with the end timestamp and additional End Note while preserving its original onset note, is no longer marked `Ongoing`, and the 30-day migraine trend map recalculates

#### Scenario: Keep an episode marked Still ongoing
- **GIVEN** the next-day ongoing follow-up prompt is displayed
- **WHEN** the user chooses `Still ongoing`
- **THEN** the prompt dismisses for the current day/session while the entry remains `Ongoing` and triggers again on a subsequent day if still unresolved

### Requirement: Same-Day and Past-Day Migraine Logging, Unrestricted Editing, and Deletion
The system SHALL allow logging multiple migraine check-ins on `Today` and past local dates (`date <= today`), SHALL block logging new migraine entries on future dates (`date > today`), and SHALL allow editing any field (including onset and end notes) or deleting any migraine entry at any time without a 15-minute lock while leaving unrelated historical records untouched.

#### Scenario: Backfill a migraine entry on a past date
- **WHEN** the user navigates to a past date and submits a valid `No`, `Cusp`, or `Yes` check-in
- **THEN** the entry is saved for that past date, daily and 30-day trends recalculate, and other dates' historical records remain untouched

#### Scenario: Prevent logging new migraine entries on future dates
- **WHEN** the user navigates to a future date (`date > today`)
- **THEN** the system does not allow submitting a new migraine check-in for that future date

#### Scenario: Edit or delete an existing migraine entry at any time
- **GIVEN** a migraine entry was created more than 15 minutes ago or on a previous day
- **WHEN** the user edits its status, pain score, timeframe, onset note, or end note (satisfying all conditional validation rules) or deletes the entry
- **THEN** the change is saved immediately, trends and linked habit completions recalculate, and unrelated historical entries remain untouched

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

### Requirement: Client-Side Persistence and Accessible Form Controls
The system SHALL persist migraine entries alongside the generalized pain medication catalog, intakes, and alert settings in the user's RLS-protected Supabase tables (`migraine_entries`, `pain_medications`, `medication_intakes`, `user_preferences`) with Realtime sync and a `localStorage` read cache, recover cleanly from missing or corrupted data, and give every form control a unique `id`, descriptive `name`, and explicit `<label>`.

#### Scenario: Recover gracefully from missing or corrupted migraine storage
- **GIVEN** browser `localStorage` has no saved migraine payload or contains malformed JSON or invalid records
- **WHEN** the application loads migraine and pain medication state
- **THEN** the system initializes cleanly to an empty migraine log with seeded default pain medications without crashing or affecting habit or mood records

#### Scenario: Expose unique accessible form controls across migraine and Sumatriptan sections
- **WHEN** the user views the migraine check-in form, pain medication recorder (including Sumatriptan controls), catalog editor, inline editors, or ongoing follow-up prompt
- **THEN** every rendered `<input>`, `<select>`, and `<textarea>` carries a unique non-empty `id`, a descriptive `name`, and a matching `<label htmlFor>`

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
