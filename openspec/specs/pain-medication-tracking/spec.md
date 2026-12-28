# pain-medication-tracking Specification

## Purpose

Defines client-side and cloud-synced acute pain medication catalog management with seeded defaults and active-ingredient metadata, structured intake logging, rolling 30-day rebound-headache metrics, Sumatriptan/codeine/duplicate-ingredient non-blocking safety alerts, and idempotent migration from legacy Sumatriptan records.

## Requirements

### Requirement: Pain Medication Catalog with Seeded Defaults and Active-Ingredient Metadata
The system SHALL maintain an acute pain medication catalog storing each item's name, medication class, strength display label, structured active ingredients (with canonical lowercase ingredient tags), optional frequency guidance, and active/archived status, SHALL seed five default medications on first load or migration, and SHALL support adding, editing, archiving/restoring, and deleting catalog items while preserving historical intake snapshots.

#### Scenario: Seed default pain medications on initial load or migration
- **GIVEN** the user has no existing pain medication catalog
- **WHEN** the application initializes or migrates legacy Sumatriptan records
- **THEN** the catalog is seeded with:
  - `Paracetamol 500mg` (Analgesic; active ingredient `paracetamol` `500 mg`)
  - `Co-codamol 30mg/500mg` (Opioid/analgesic combo; active ingredients `codeine` `30 mg` and `paracetamol` `500 mg`)
  - `Ibuprofen 200mg` (NSAID; active ingredient `ibuprofen` `200 mg`)
  - `Ibuprofen 200mg & Codeine 12.8mg` (NSAID/opioid combo; active ingredients `ibuprofen` `200 mg` and `codeine` `12.8 mg`)
  - `Sumatriptan` (Triptan; active ingredient `sumatriptan`, supporting `50mg` and `100mg` dose presets)

#### Scenario: Add a custom pain medication with active-ingredient tags
- **WHEN** the user adds a new medication with a name, type, strength display label, one or more active ingredients with canonical tags, and optional frequency guidance
- **THEN** the medication is saved to the catalog and becomes immediately available for intake logging and ingredient-overlap checks

#### Scenario: Edit or archive a catalog medication without mutating historical intakes
- **GIVEN** a catalog medication has previously logged intakes
- **WHEN** the user edits the catalog medication's label or archives it
- **THEN** previously logged intakes retain their recorded medication name and strength snapshot, and archived medications are hidden from quick-log choices while remaining visible in historical logs and restorable from catalog management

#### Scenario: Delete a catalog medication safely
- **GIVEN** a catalog medication exists
- **WHEN** the user deletes the medication from the catalog
- **THEN** the medication is removed from the active catalog without deleting or corrupting any previously logged intakes that referenced it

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

### Requirement: Rolling 30-Day Rebound-Headache Metrics and 10-Day Flag
The system SHALL compute rolling 30-day metrics across `today` and the prior 29 local calendar days (`30` local dates inclusive), SHALL count total distinct local calendar days on which **any** acute pain medication was logged (deduplicating multiple tablets and multiple distinct medications on the same day as `1` medication day), and SHALL raise a non-blocking rebound-headache **Flag** whenever distinct medication days reach `10` or more in the rolling 30-day window.

#### Scenario: Deduplicate multiple tablets and mixed medications on the same day
- **GIVEN** on `2026-12-10` the user logs `2` tablets of `Paracetamol 500mg` at `09:00`, `1` tablet of `Ibuprofen 200mg` at `13:00`, and `1` tablet of `Sumatriptan` (`50mg`) at `18:00`
- **WHEN** rolling 30-day metrics are evaluated
- **THEN** `2026-12-10` counts as `1` distinct medication day toward the rolling 30-day total

#### Scenario: Raise rebound-headache flag at 10 distinct medication days across mixed medications
- **GIVEN** the user has logged pain medications across `9` distinct local dates within the rolling 30-day window using a mix of `Paracetamol 500mg`, `Ibuprofen 200mg`, `Co-codamol 30mg/500mg`, and `Sumatriptan`
- **WHEN** the user logs any pain medication on a 10th distinct local date within the same 30-day window
- **THEN** the system raises the non-blocking 10-day rebound-headache flag (`10 / 30` distinct medication days) while still saving the intake

#### Scenario: Exclude intakes older than the rolling 30-day window
- **GIVEN** an intake was logged `30` days before `today` (outside the `today` + prior `29` days window)
- **WHEN** rolling 30-day metrics are evaluated for `today`
- **THEN** that older intake is excluded from the rolling 30-day distinct medication day count

### Requirement: Sumatriptan Consecutive-Day Flag, 7-Tablet Rolling Warning, and Daily Maximum Indicator
The system SHALL match Sumatriptan intakes case-insensitively on `"Sumatriptan"`, SHALL raise a non-blocking **Flag** on `2` or more consecutive local calendar days of Sumatriptan use, SHALL raise a non-blocking **Warning** at `7` or more Sumatriptan tablets in the rolling 30-day window (strictly scoped to Sumatriptan), and SHALL highlight days exceeding `200mg` Sumatriptan on the 30-day trend strip.

#### Scenario: Raise Sumatriptan consecutive-day flag on 2 consecutive local days
- **GIVEN** the user logged `Sumatriptan` on `2026-12-11`
- **WHEN** the user logs `sumatriptan` (case-insensitive match) on `2026-12-12`
- **THEN** the system raises the non-blocking Sumatriptan consecutive-day flag (`2` consecutive days) without blocking the log

#### Scenario: Scope 7-tablet rolling 30-day warning strictly to Sumatriptan
- **GIVEN** within the rolling 30-day window the user has logged `6` Sumatriptan tablets and `12` tablets of `Paracetamol 500mg` and `Co-codamol 30mg/500mg`
- **WHEN** rolling 30-day safety alerts are evaluated
- **THEN** the 7-tablet Sumatriptan warning is NOT active
- **AND** when the user logs `1` additional Sumatriptan tablet (bringing Sumatriptan to `7` tablets in 30 days), the non-blocking 7-tablet Sumatriptan warning activates immediately

#### Scenario: Highlight days exceeding 200mg Sumatriptan on the 30-day trend strip
- **GIVEN** Sumatriptan intakes total `250mg` on a day (for example, two `100mg` tablets and one `50mg` tablet)
- **WHEN** the user views the 30-day medication trend strip
- **THEN** that day renders with the reddish warning indicator (`--danger`) noting Sumatriptan intake above the `200mg` daily maximum

### Requirement: Dedicated Codeine Consecutive-Day Warning with Optional Snooze and Prescriber Plan Note
The system SHALL detect consecutive local calendar days on which any medication containing the `codeine` ingredient tag is logged, SHALL raise a non-blocking warning at `3` or more consecutive local calendar days prompting a GP or pharmacist check-in, and SHALL allow the user to optionally snooze the warning or record a prescriber-directed plan note without losing underlying streak tracking.

#### Scenario: Trigger codeine warning across mixed codeine-containing products on 3 consecutive days
- **GIVEN** the user logged `Co-codamol 30mg/500mg` on `2026-12-10` and `Ibuprofen 200mg & Codeine 12.8mg` on `2026-12-11`
- **WHEN** the user logs `Co-codamol 30mg/500mg` on `2026-12-12`
- **THEN** the system recognizes `3` consecutive local calendar days of `codeine`-tagged medication and displays a non-blocking warning prompting a GP/pharmacist check-in

#### Scenario: Snooze codeine warning or save a prescriber-directed plan note
- **GIVEN** the 3-day codeine consecutive-day warning is active
- **WHEN** the user saves a prescriber-directed plan note or snoozes the warning until a chosen local date
- **THEN** the warning reflects the snoozed state or displays the saved prescriber-directed plan note alongside a compact status indicator, while continuing to track codeine streak days accurately

### Requirement: Same-Day Duplicate-Ingredient Overlap Notice and Combination-Analgesic Guidance
The system SHALL compare active-ingredient tags across all intakes logged on the same local calendar day, SHALL display a non-blocking duplicate-ingredient warning whenever two or more distinct medications sharing an active-ingredient tag are logged on the same day, and SHALL display a persistent informational note highlighting that combination analgesics (especially codeine-containing products) carry elevated rebound-headache risk.

#### Scenario: Surface non-blocking duplicate-ingredient notice for Paracetamol and Co-codamol on the same day
- **GIVEN** the user has logged `Paracetamol 500mg` on `2026-12-12`
- **WHEN** the user logs `Co-codamol 30mg/500mg` on `2026-12-12`
- **THEN** both intakes are saved without blocking and the system displays a non-blocking duplicate-ingredient warning identifying overlapping `paracetamol` across `Paracetamol 500mg` and `Co-codamol 30mg/500mg`

#### Scenario: Surface non-blocking duplicate-ingredient notice for Ibuprofen and Ibuprofen & Codeine on the same day
- **GIVEN** the user has logged `Ibuprofen 200mg` on `2026-12-12`
- **WHEN** the user logs `Ibuprofen 200mg & Codeine 12.8mg` on `2026-12-12`
- **THEN** both intakes are saved without blocking and the system displays a non-blocking duplicate-ingredient warning identifying overlapping `ibuprofen` across both products

#### Scenario: Display informational note on combination analgesics and rebound-headache risk
- **WHEN** the user views the pain medication tracker section
- **THEN** the interface presents a clear, accessible informational note explaining that combination analgesics (especially codeine products) carry an elevated risk of rebound headaches

### Requirement: Non-Blocking Reactive Recalculation on Deletion and Restore
The system SHALL never block logging an intake because of an active safety flag, warning, or duplicate-ingredient notice, and SHALL immediately recalculate all rolling 30-day metrics, consecutive-day streaks, safety flags, duplicate-ingredient notices, and 30-day trend visuals whenever an intake is added, edited, deleted, or restored from backup.

#### Scenario: Deleting a triggering intake clears active safety flags and overlap notices immediately
- **GIVEN** the user has `10` distinct medication days in the rolling 30-day window (10-day flag active), a `3`-day codeine streak (codeine warning active), or a same-day `Paracetamol 500mg` + `Co-codamol 30mg/500mg` overlap notice
- **WHEN** the user deletes the triggering intake
- **THEN** the affected flag, codeine warning, or duplicate-ingredient notice clears immediately upon recalculation and the 30-day trend strip updates without requiring a page reload

### Requirement: Backwards-Compatible Idempotent Legacy Sumatriptan Migration
The system SHALL automatically and idempotently migrate any legacy Sumatriptan-only records in local storage, JSON backups, or cloud storage into the generalized pain medication model on load/import without data loss, preserving every historical record's `id`, local `date`, `time`, `doseMg`, `createdAt`, and `updatedAt` timestamps.

#### Scenario: Automatically migrate legacy Sumatriptan records idempotently on load
- **GIVEN** persisted v1 migraine storage contains historical Sumatriptan records (`{ id, date, time, doseMg, createdAt, updatedAt }`) and no medication catalog
- **WHEN** the application loads and runs migration (once or repeatedly)
- **THEN** the five default catalog medications are seeded, every legacy Sumatriptan record is preserved as a `Sumatriptan` intake with `strengthLabel: "${doseMg}mg"`, `doseMg`, `tabletsTaken: 1`, and identical `id`, `date`, `time`, `createdAt`, and `updatedAt`, and repeated runs produce identical state with zero duplicates
