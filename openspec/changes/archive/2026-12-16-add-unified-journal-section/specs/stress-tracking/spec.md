# stress-tracking Spec Delta

## ADDED Requirements

### Requirement: Inline Stress Note Display Shows Only the Last Note of the Selected Day
The system SHALL display only the most recent note taken on the selected day within each of the Work Stress and Home Stress inline note areas, while preserving all stress notes for the day in browser storage and displaying the full newest-first history in the bottom Journal section.

#### Scenario: Multiple stress notes taken on the same day
- **GIVEN** the user logs three Work Stress entries with notes at 09:00, 13:00, and 18:00 on the same day
- **WHEN** the user views the inline note area in the Work Stress section for that day
- **THEN** only the 18:00 note (the last note taken that day) is displayed inline in the Work Stress section
- **AND** all three notes remain persisted and visible newest-first in the bottom Journal section

#### Scenario: Selected day has no stress notes in a domain
- **GIVEN** Home Stress has check-ins for the selected day without any notes attached (and a previous day had a Home Stress note)
- **WHEN** the user views the Home Stress inline note area for the selected day
- **THEN** no previous day's note leaks into the selected day's view and the inline note area shows its empty/add-note state

## MODIFIED Requirements

### Requirement: Heatmap-Ready Client-Side Persistence and Backwards Compatibility
The system SHALL persist Work Stress and Home Stress entries and notes in browser `localStorage` with versioned schema metadata and full local timestamp fields (ISO timestamp, local date, day of week, and hour of day) for a future heatmap without rendering a stress heatmap or multi-page journal UI, while preserving pre-existing persisted records and backups cleanly without data loss or retroactive mutation.

#### Scenario: Store heatmap-compatible local timestamp fields on stress entry creation
- **WHEN** a Work Stress or Home Stress entry is submitted
- **THEN** the persisted record stores the stress domain (`work` or `home`), ISO-8601 creation timestamp, local `YYYY-MM-DD` date, local day of week (`0`–`6`), and local hour of day (`0`–`23`) so a future heatmap can aggregate by day of week and hour of day

#### Scenario: Preserve pre-existing persisted records and legacy backups without data loss or retroactive mutation
- **GIVEN** pre-existing browser storage or an older JSON backup contains habits, historical completions, schedule overrides, Shields, mood logs, migraine/Sumatriptan records, and preferences without any stress data
- **WHEN** the application loads or restores that pre-stress backup
- **THEN** stress state initializes cleanly to an empty versioned state without crashing, and all pre-existing historical records remain completely untouched without retroactive mutation

#### Scenario: Recover gracefully from missing or corrupted stress storage and enforce scope boundaries
- **GIVEN** browser storage has no saved stress payload or contains malformed JSON or invalid stress records
- **WHEN** the application loads and the user interacts with Work Stress and Home Stress controls
- **THEN** stress state recovers cleanly to an empty or sanitized state without affecting habits, mood, migraine, or journal data, every rendered stress form control exposes a unique `id`, descriptive `name`, and matching `<label htmlFor>`, no stress heatmap UI or multi-page journal UI is rendered, and all persistence remains client-side in browser `localStorage` with no backend server, authentication, or external AI API calls
