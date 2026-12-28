# Spec Delta

## MODIFIED Requirements

### Requirement: Pre-Restore Structural, Schema, and Data-Integrity Validation
The system SHALL validate any selected backup payload for well-formed JSON, supported schema version (`1` or `2`), valid Gregorian `YYYY-MM-DD` dates and ISO-8601 timestamps, Postgres `CHECK` length and Shield bounds (`0..8`, no system-habit `protectedDays`), canonical category names, and referential integrity across all datasets before offering or applying a restore, rejecting failures without modifying existing data.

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
- **WHEN** the user selects a backup containing an impossible calendar date (such as `2026-02-31`), a string exceeding Postgres `CHECK` length limits, `shields.count` outside `0..8`, a system-habit key in `shields.protectedDays` or `extraTargets`, an out-of-range mood, stress, or pain score, a migraine end timestamp earlier than start, an invalid v2 pain medication catalog item or intake (`tabletsTaken <= 0` or `> 50`), duplicate record IDs, or a broken referential key
- **THEN** validation strictly rejects the import before any write occurs and leaves all existing persisted data completely intact

#### Scenario: Canonicalize case-variant habit categories and preserve round-trip replay idempotency
- **GIVEN** a valid backup contains a habit assigned to `"fitness"` alongside `"Fitness"` in `categories`, or browser `localStorage` cache contains dirty/duplicate entries that are sanitized and clamped on read
- **WHEN** the backup is validated, exported, and re-imported repeatedly, or a cached dataset is exported and re-imported
- **THEN** `habit.category` canonicalizes to `"Fitness"` matching `categories`, repeated import/export reaches an exact fixed point without duplicates or retroactive historical mutation, and `localStorage` cache reads sanitize and deduplicate gracefully without breaking re-export

### Requirement: Overwrite Confirmation, Atomic Restore, and Accessible Client-Side Controls
The system SHALL require explicit confirmation before overwriting all seven managed storage keys and cloud records on import, preserve local-only unsaved journal drafts, allow cancellation without side effects, roll back partial local writes on error, retain pending atomic `replace_user_data` retries on cloud restore error, and expose accessible `id`, `name`, and `<label htmlFor>` associations.

#### Scenario: Prompt for confirmation before overwriting existing data and apply on confirm
- **GIVEN** existing persisted data and local-only unsaved journal drafts (`newEntry` and/or `edits`) are present and the user selects a valid JSON backup file
- **WHEN** the user confirms the overwrite prompt summarizing the backup
- **THEN** all seven managed storage keys (`tracker`, `mood`, `migraine`, `stress`, `journal`, `theme`, `groupByCategory`) and active UI views overwrite atomically to the restored dataset, cloud records replace via `replace_user_data` when signed in, built-in system habits synchronize cleanly, and local unsaved journal `newEntry` and `edits` drafts remain preserved (with unmatched `edits` surfaced as deleted-entry drafts)

#### Scenario: Cancel import confirmation leaves existing data untouched
- **GIVEN** existing persisted data is loaded and a valid JSON backup file is staged at the overwrite confirmation prompt
- **WHEN** the user cancels or dismisses the confirmation prompt
- **THEN** no database rows or browser storage keys are written and all existing habits, logs, Shields, mood, stress, migraine, pain medication, journal records, and preferences remain unchanged

#### Scenario: Handle storage write failure without partial corruption or crash
- **GIVEN** browser storage throws mid-write across any of the seven managed keys, or the signed-in cloud `replace_user_data` RPC fails during restore
- **WHEN** the user confirms restoring a valid backup
- **THEN** any partial local storage write rolls back all seven managed keys atomically to the pre-restore snapshot with a non-crashing error alert
- **AND** if local restore succeeds while cloud `replace_user_data` fails, the sync state machine retains a pending full-replace state that suppresses Realtime clobbering and re-runs `replace_user_data` on `Retry sync` so deleted pre-restore cloud rows are wiped atomically

#### Scenario: Expose accessible form identification and keep backup strictly client-side
- **WHEN** the user opens and interacts with the backup and restore interface
- **THEN** every rendered form field control exposes a unique non-empty `id`, a descriptive `name`, and a matching `<label htmlFor>`, and JSON file parsing and validation run client-side before syncing confirmed restores to Supabase Postgres and the local cache
