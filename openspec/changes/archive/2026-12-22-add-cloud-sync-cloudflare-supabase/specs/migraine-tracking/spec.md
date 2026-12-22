# migraine-tracking Spec Delta

## MODIFIED Requirements

### Requirement: Client-Side Persistence and Accessible Form Controls
The system SHALL persist migraine entries (including optional end notes) and Sumatriptan records in the user's RLS-protected Supabase tables (`migraine_entries`, `sumatriptan_entries`) with Realtime sync and a `localStorage` read cache, recover cleanly from missing or corrupted data, and give every form control a unique `id`, descriptive `name`, and explicit `<label>`.

#### Scenario: Recover gracefully from missing or corrupted migraine storage
- **GIVEN** browser `localStorage` has no saved migraine payload or contains malformed JSON or invalid records
- **WHEN** the application loads migraine and Sumatriptan state
- **THEN** the system initializes cleanly to an empty or sanitized state without crashing or affecting habit or mood records

#### Scenario: Expose unique accessible form controls across migraine and Sumatriptan sections
- **WHEN** the user views the migraine check-in form, Sumatriptan recorder, inline editors, or ongoing follow-up prompt
- **THEN** every rendered `<input>`, `<select>`, and `<textarea>` carries a unique non-empty `id`, a descriptive `name`, and a matching `<label htmlFor>`
