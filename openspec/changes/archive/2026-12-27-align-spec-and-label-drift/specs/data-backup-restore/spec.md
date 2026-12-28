# data-backup-restore Delta Specification

## MODIFIED Requirements

### Requirement: Overwrite Confirmation, Atomic Restore, and Accessible Client-Side Controls
The system SHALL require explicit user confirmation before overwriting existing persisted data (cloud-synced records and local cache) on import, allow cancellation without side effects, apply confirmed restores atomically with immediate UI refresh and non-crashing feedback, and expose accessible id, name, and label associations on all backup form controls.

#### Scenario: Prompt for confirmation before overwriting existing data and apply on confirm
- **GIVEN** existing persisted data is loaded and the user selects a valid JSON backup file
- **WHEN** the system presents the overwrite confirmation prompt summarizing the backup (including migraine entries, pain medication catalog items, and medication intakes) and the user confirms restore
- **THEN** all persisted records (in Supabase when signed in and the local browser cache) and active UI views update atomically to the restored dataset, built-in system habits synchronize cleanly, and non-crashing confirmation feedback is displayed

#### Scenario: Cancel import confirmation leaves existing data untouched
- **GIVEN** existing persisted data is loaded and a valid JSON backup file is staged at the overwrite confirmation prompt
- **WHEN** the user cancels or dismisses the confirmation prompt
- **THEN** no database rows or browser storage keys are written and all existing habits, logs, Shields, mood, stress, migraine, pain medication, journal records, and preferences remain unchanged

#### Scenario: Handle storage write failure without partial corruption or crash
- **GIVEN** browser storage or cloud persistence throws an error or rejects a write during restore
- **WHEN** the user confirms restoring a valid backup
- **THEN** the system rolls back any partial local storage writes to the pre-restore snapshot, reports the error clearly, keeps the application responsive, and displays a non-crashing error alert

#### Scenario: Expose accessible form identification and keep backup strictly client-side
- **WHEN** the user opens and interacts with the backup and restore interface
- **THEN** every rendered form field control exposes a unique non-empty `id`, a descriptive `name`, and a matching `<label htmlFor>`, and JSON file parsing and validation run client-side before syncing confirmed restores to Supabase Postgres and the local cache
