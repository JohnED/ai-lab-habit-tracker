# stress-tracking Spec Delta

## MODIFIED Requirements

### Requirement: Heatmap-Ready Client-Side Persistence and Backwards Compatibility
The system SHALL persist Work Stress and Home Stress entries and notes in the user's RLS-protected Supabase `stress_entries` table (Realtime-synced) with a `localStorage` read cache, schema metadata, and local timestamp fields (ISO, local date, day of week, hour) for a future heatmap, without rendering a stress heatmap or multi-page journal UI and without mutating legacy records.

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
- **THEN** stress state recovers cleanly to an empty or sanitized state without affecting habits, mood, migraine, or journal data, every rendered stress form control exposes a unique `id`, descriptive `name`, and matching `<label htmlFor>`, no stress heatmap UI, multi-page journal UI, or external AI API call is rendered, and entries persist in the user's RLS-protected Supabase `stress_entries` table with a `localStorage` read cache
