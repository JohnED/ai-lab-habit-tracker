# migraine-tracking Delta Specification

## REMOVED Requirements

### Requirement: Separate Sumatriptan Recording with Today/Yesterday Toggle and Editable Time
**Reason**: Superseded by the generalized `pain-medication-tracking` capability, which supports logging any catalog pain medication (including Sumatriptan with `50mg` and `100mg` presets) on `Today`, `Yesterday`, or the selected past date.
**Migration**: Existing Sumatriptan records are automatically and idempotently migrated into generalized `MedicationIntake` entries linked to the seeded `Sumatriptan` catalog medication without data loss.

## MODIFIED Requirements

### Requirement: Two 30-Day Trend Maps for Migraines and Sumatriptan Intake
The system SHALL display two interactive 30-day trend strips in the visual summary area—one for Migraines & Intensity (daily peak severity across overlapped days with a distinct calm marker for logged `No` days) and one for Pain Medications Taken (highlighting every distinct medication day across all acute pain medications, displaying daily medication/tablet summaries, and applying a reddish warning hue `--danger` whenever Sumatriptan exceeds `200mg` on a day).

#### Scenario: Display 30-day Migraines and Intensity trend using daily peak severity
- **GIVEN** past 30 days include an unlogged day, a day logged `No`, a day logged `Cusp`, and a day with both `No` and `Yes` (pain `8`)
- **WHEN** the user views the `Last 30 days migraines & intensity` strip
- **THEN** the unlogged day shows a neutral empty stub, the `No` day shows a distinct calm clear-day marker, the `Cusp` day shows a cusp indicator, the mixed day plots peak intensity `Yes (8 / 10)`, and clicking any day selects that date

#### Scenario: Reflect overnight episodes across overlapped days on the Migraine trend strip
- **GIVEN** a `Yes` (pain `7`) episode started on Tuesday at `19:00` and ended on Wednesday at `10:30`
- **WHEN** the user views the 30-day Migraines & Intensity strip
- **THEN** both Tuesday and Wednesday reflect the pain `7` migraine unless a higher-severity entry is logged on either day

#### Scenario: Display 30-day Sumatriptan trend and highlight days exceeding 200mg in red
- **GIVEN** standalone medication records include `100mg` Sumatriptan on Day A, `200mg` Sumatriptan on Day B, and `250mg` Sumatriptan on Day C (for example, `100mg` + `100mg` + `50mg`)
- **WHEN** the user views the 30-day Pain Medications trend strip
- **THEN** Day A and Day B render in the standard medication tone with accessible summaries, while Day C (`> 200mg` Sumatriptan) renders in a reddish warning hue (`--danger`) indicating intake above the `200mg` daily maximum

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
