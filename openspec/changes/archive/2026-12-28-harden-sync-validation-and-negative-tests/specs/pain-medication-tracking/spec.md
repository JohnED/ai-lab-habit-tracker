# Spec Delta

## MODIFIED Requirements

### Requirement: Structured Pain Medication Intake Logging with Flexible Past-Day Support
The system SHALL provide a standalone pain medication recorder separate from migraine check-in forms to log active (non-archived) catalog medications with a strength snapshot, numeric `tabletsTaken` (default `1`), local `YYYY-MM-DD` date (`Today`, `Yesterday`, or selected past date), editable local `HH:MM` time, and optional note, hiding the quick-log form on future dates (`date > today`) and allowing unrestricted edits and deletions.

#### Scenario: Log a pain medication intake with default tablet count and separate strength snapshot
- **WHEN** the user selects `Co-codamol 30mg/500mg`, leaves `tabletsTaken` at its default `1`, keeps `Today` and current local time, optionally adds a note, and submits
- **THEN** the system saves the intake with the medication reference, strength label `30mg/500mg`, numeric `tabletsTaken: 1`, resolved local date, local time, and active-ingredient snapshot without altering migraine check-ins or the `Log Migraine` habit

#### Scenario: Log a Sumatriptan intake preserving 50mg and 100mg dose presets
- **WHEN** the user selects `Sumatriptan`, chooses `50mg` or `100mg`, specifies `tabletsTaken` (default `1`), selects `Today` or `Yesterday`, and submits
- **THEN** the system records the Sumatriptan intake with its selected `mg` dose, `tabletsTaken`, local date, and time

#### Scenario: Backfill a pain medication intake on a selected past date and block future dates
- **GIVEN** the user navigates to a past date (`date < today`)
- **WHEN** the user logs a pain medication intake for the selected date
- **THEN** the intake is saved on that past local date and rolling 30-day metrics recalculate immediately
- **AND** when the user navigates to a future date (`date > today`), the pain medication section hides the quick-log intake form and displays a future-date notice while domain logging also rejects `date > today`

#### Scenario: Edit or delete an existing intake without mutating unrelated history
- **GIVEN** a pain medication intake exists on a date
- **WHEN** the user edits its strength/dose, `tabletsTaken`, time, or note, or deletes the intake
- **THEN** the change saves immediately, all rolling 30-day metrics, safety flags, ingredient-overlap notices, and trend visuals recalculate immediately, and unrelated historical records remain untouched

#### Scenario: Reject logging new intakes for archived catalog medications
- **GIVEN** a pain medication in the catalog has been archived (`archivedAt` is set)
- **WHEN** a caller attempts to log a new intake referencing that archived medication ID
- **THEN** domain intake creation rejects the request with a validation error without creating an intake, while all previously logged historical intakes for that medication remain intact
