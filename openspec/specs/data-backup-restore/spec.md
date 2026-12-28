# data-backup-restore Specification

## Purpose

Defines client-side JSON backup export and validated, backwards-compatible, confirmation-gated import/restore across all persisted data—including habits, completions, schedule overrides, ad hoc extra targets, Shields, preferences, mood entries with notes, stress entries with notes, migraine entries, pain medication catalog and intakes, and standalone journal entries—syncing confirmed restores atomically to the authenticated user's Supabase Postgres database and local browser cache.

## Requirements

### Requirement: Complete Client-Side JSON Backup Export with Metadata
The system SHALL export all persisted user data—habits, categories, completions, schedule overrides, Shields, preferences, mood, stress, migraine entries, pain medication catalog, generalized medication intakes, codeine-alert settings, and standalone journal entries—as a downloadable UTF-8 JSON file containing `format`, `schemaVersion: 2`, and an ISO-8601 `exportedAt` timestamp without mutating stored data.

#### Scenario: Export full persisted dataset with schema version and timestamp
- **GIVEN** habits with historical completions, schedule overrides, custom categories, Shields, preferences, mood entries with notes, stress entries with notes, migraine entries, pain medication catalog items, medication intakes, codeine-alert settings, and standalone journal entries exist in storage
- **WHEN** the user triggers JSON backup export
- **THEN** the system generates a downloadable JSON backup payload containing `format: "habit-tracker-backup"`, `schemaVersion: 2`, an ISO-8601 `exportedAt` timestamp, and all persisted datasets while existing storage remains untouched

#### Scenario: Export cleanly when optional trackers or preferences have no saved entries
- **GIVEN** no mood entries, stress entries, migraine entries, medication intakes, standalone journal entries, or explicit theme preference have been saved
- **WHEN** the user triggers JSON backup export
- **THEN** the system produces a valid `schemaVersion: 2` JSON backup containing empty entry collections, the seeded pain medication catalog, and unset/default preference values without error

### Requirement: Pre-Restore Structural, Schema, and Data-Integrity Validation
The system SHALL validate any selected backup payload for well-formed JSON, supported schema version (`1` or `2`), valid timestamps, and record-level structural and referential integrity across all datasets (including pain medication catalog items and intakes) before offering or applying a restore, returning a structured error and leaving existing data untouched whenever validation fails.

#### Scenario: Reject malformed JSON without modifying existing data
- **GIVEN** existing habits, historical completion logs, Shields, and preferences are persisted in browser storage
- **WHEN** the user selects a truncated or non-JSON file to import
- **THEN** validation rejects the file with a descriptive error message, does not offer overwrite confirmation, and leaves all existing persisted records untouched

#### Scenario: Reject unsupported schema version or unrecognized JSON document
- **GIVEN** existing persisted data is present in browser storage
- **WHEN** the user selects a JSON file declaring an unsupported future `schemaVersion` (such as `3`) or an unrelated JSON object structure
- **THEN** validation rejects the payload with a clear schema version or format error without crashing or modifying stored data

#### Scenario: Reject corrupted records or broken referential keys inside a backup
- **GIVEN** existing persisted data is present in browser storage
- **WHEN** the user selects a backup containing a malformed habit, an out-of-range mood or pain score, a migraine end timestamp earlier than its start timestamp, a pain medication with an empty name or intake with `tabletsTaken <= 0`, duplicate record IDs, or a completion, override, or Shield key referencing an unknown habit or invalid date
- **THEN** validation rejects the import before any write occurs and leaves all existing persisted data completely intact

### Requirement: Backwards-Compatible Import and Deterministic Idempotent Migration
The system SHALL accept valid legacy `schemaVersion: 1` backups (including legacy Sumatriptan-only `medications` arrays) and partial payloads by applying deterministic, idempotent `v1 → v2` migration and defaults while preserving all historical completion counts, targets, overrides, Shields, and timestamped mood, stress, migraine, medication, and journal entries without retroactive mutation.

#### Scenario: Import legacy v1 tracker payload missing newer optional fields and sections
- **GIVEN** a pre-existing v1 JSON payload contains habits, schedule overrides, and historical completions (and optionally legacy Sumatriptan records) but omits newer optional sections such as `categories`, `shields`, `mood`, `stress`, `journal`, `preferences`, or a pain medication catalog
- **WHEN** the user imports and confirms restoring that legacy payload
- **THEN** the system deterministically populates starter categories, seeded default pain medications, migrated Sumatriptan intakes (if present), empty defaults for omitted trackers, and default preferences while preserving every historical record without retroactive mutation

#### Scenario: Round-trip export and import preserves historical accuracy idempotently
- **GIVEN** a populated tracker contains multi-slot historical target changes, paused and ended lifecycle periods, Shield-protected days, timestamped mood and stress entries with notes, ongoing and resolved migraine entries with optional end notes, custom and archived pain medications, mixed medication intakes with notes, codeine-alert settings, standalone formatted journal entries, and theme and grouping preferences
- **WHEN** the user exports a `schemaVersion: 2` JSON backup and re-imports it (once or repeatedly)
- **THEN** every historical completion count, prior daily target, Shield and streak state, timestamped mood, stress, migraine, pain medication catalog item, medication intake, alert setting, standalone journal entry, and preference restores identically with idempotent results and zero data loss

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
