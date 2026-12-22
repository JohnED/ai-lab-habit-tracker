# data-backup-restore Specification

## Purpose

Defines client-side JSON backup export and validated, backwards-compatible, confirmation-gated import/restore across all persisted data—including habits, completions, schedule overrides, ad hoc extra targets, Shields, preferences, mood entries with notes, stress entries with notes, migraine and Sumatriptan logs, and standalone journal entries—syncing confirmed restores atomically to the authenticated user's Supabase Postgres database and local browser cache.

## Requirements

### Requirement: Complete Client-Side JSON Backup Export with Metadata
The system SHALL export all persisted browser data—habits, categories, daily completions, schedule overrides, central Shields, preferences, mood entries with notes, stress entries with notes, migraine and Sumatriptan records, and standalone journal entries—as a downloadable UTF-8 JSON file containing a format identifier, integer schema version metadata, and an ISO-8601 export timestamp without mutating stored data.

#### Scenario: Export full persisted dataset with schema version and timestamp
- **GIVEN** habits with historical completions, schedule overrides, custom categories, Shields, preferences, mood entries with notes, stress entries with notes, migraine and Sumatriptan entries, and standalone journal entries exist in browser storage
- **WHEN** the user triggers JSON backup export
- **THEN** the system generates a downloadable JSON backup payload containing the format identifier (`habit-tracker-backup`), `schemaVersion: 1`, an ISO-8601 `exportedAt` timestamp, and all persisted datasets including standalone journal entries while existing browser storage remains untouched

#### Scenario: Export cleanly when optional trackers or preferences have no saved entries
- **GIVEN** no mood entries, stress entries, migraine or Sumatriptan records, standalone journal entries, or explicit theme preference have been saved in browser storage
- **WHEN** the user triggers JSON backup export
- **THEN** the system produces a valid versioned JSON backup containing empty mood, stress, migraine, and journal collections alongside unset/default preference values without error

### Requirement: Pre-Restore Structural, Schema, and Data-Integrity Validation
The system SHALL validate any selected backup payload for well-formed JSON, supported schema version, valid timestamps, and record-level structural and referential integrity before offering or applying a restore, returning a structured error result and leaving all existing persisted browser data untouched whenever validation fails.

#### Scenario: Reject malformed JSON without modifying existing data
- **GIVEN** existing habits, historical completion logs, Shields, and preferences are persisted in browser storage
- **WHEN** the user selects a truncated or non-JSON file to import
- **THEN** validation rejects the file with a descriptive error message, does not offer overwrite confirmation, and leaves all existing persisted records untouched

#### Scenario: Reject unsupported schema version or unrecognized JSON document
- **GIVEN** existing persisted data is present in browser storage
- **WHEN** the user selects a JSON file declaring an unsupported future `schemaVersion` or an unrelated JSON object structure
- **THEN** validation rejects the payload with a clear schema version or format error without crashing or modifying stored data

#### Scenario: Reject corrupted records or broken referential keys inside a backup
- **GIVEN** existing persisted data is present in browser storage
- **WHEN** the user selects a backup containing a malformed habit, an out-of-range mood or pain score, a migraine end timestamp earlier than its start timestamp, duplicate record IDs, or a completion, override, or Shield key referencing an unknown habit or invalid date
- **THEN** validation rejects the import before any write occurs and leaves all existing persisted data completely intact

### Requirement: Backwards-Compatible Import and Deterministic Idempotent Migration
The system SHALL accept valid legacy and partial v1 payloads during import by applying deterministic, idempotent defaults for omitted optional sections or fields while preserving all historical completion counts, prior daily targets, schedule overrides, Shields, and timestamped mood, stress, migraine, medication, and standalone journal entries without retroactive mutation.

#### Scenario: Import legacy v1 tracker payload missing newer optional fields and sections
- **GIVEN** a pre-existing v1 JSON payload contains habits, schedule overrides, and historical completions but omits `categories`, `shields`, `targetHistory`, `inactivePeriods`, `mood`, `stress`, `migraine`, `journal`, and `preferences`
- **WHEN** the user imports and confirms restoring that legacy payload
- **THEN** the system deterministically populates starter categories, empty default Shield, mood, stress, migraine, and journal collections, and default preferences while preserving every historical completion record and schedule override without retroactive mutation

#### Scenario: Round-trip export and import preserves historical accuracy idempotently
- **GIVEN** a populated tracker contains multi-slot historical target changes, paused and ended lifecycle periods, Shield-protected days, timestamped mood and stress entries with notes, ongoing and resolved migraine entries with optional end notes, Sumatriptan doses, standalone formatted journal entries, and theme and grouping preferences
- **WHEN** the user exports a JSON backup and re-imports it (once or repeatedly)
- **THEN** every historical completion count, prior daily target, Shield and streak state, timestamped mood, stress, migraine, medication, and standalone journal entry (preserving formatting and write timestamps), and preference restores identically with idempotent results and zero data loss

### Requirement: Overwrite Confirmation, Atomic Restore, and Accessible Client-Side Controls
The system SHALL require explicit user confirmation before overwriting existing persisted data (cloud-synced records and local cache) on import, allow cancellation without side effects, apply confirmed restores atomically with immediate UI refresh and non-crashing feedback, and expose accessible id, name, and label associations on all backup form controls.

#### Scenario: Prompt for confirmation before overwriting existing data and apply on confirm
- **GIVEN** existing persisted data is loaded and the user selects a valid JSON backup file
- **WHEN** the system presents the overwrite confirmation prompt summarizing the backup and the user confirms restore
- **THEN** all persisted records (in Supabase when signed in and the local browser cache) and active UI views update atomically to the restored dataset, built-in system habits synchronize cleanly, and non-crashing confirmation feedback is displayed

#### Scenario: Cancel import confirmation leaves existing data untouched
- **GIVEN** existing persisted data is loaded and a valid JSON backup file is staged at the overwrite confirmation prompt
- **WHEN** the user cancels or dismisses the confirmation prompt
- **THEN** no database rows or browser storage keys are written and all existing habits, logs, Shields, mood, stress, migraine, journal records, and preferences remain unchanged

#### Scenario: Handle storage write failure without partial corruption or crash
- **GIVEN** browser storage or cloud persistence throws an error or rejects a write during restore
- **WHEN** the user confirms restoring a valid backup
- **THEN** the system rolls back any partial local storage writes to the pre-restore snapshot, reports the error clearly, keeps the application responsive, and displays a non-crashing error alert

#### Scenario: Expose accessible form identification and keep backup strictly client-side
- **WHEN** the user opens and interacts with the backup and restore interface
- **THEN** every rendered form field control exposes a unique non-empty `id`, a descriptive `name`, and a matching `<label htmlFor>`, and JSON file parsing/validation runs client-side before syncing confirmed restores to the authenticated user's Supabase records and local cache
