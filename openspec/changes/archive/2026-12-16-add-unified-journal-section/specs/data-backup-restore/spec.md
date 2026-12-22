# data-backup-restore Spec Delta

## MODIFIED Requirements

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
