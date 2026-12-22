# mood-tracking Spec Delta

## MODIFIED Requirements

### Requirement: Heatmap-Ready Timestamp Storage and Client-Side Persistence
The system SHALL persist mood entries and notes in the authenticated user's Supabase Postgres `mood_entries` table (protected by RLS and synced via Realtime) with a browser `localStorage` read cache and graceful handling for missing or corrupted data, and SHALL store full timestamp metadata (including ISO timestamp, local date, day of week, and hour of day) on each entry to support a future day-of-week by hour-of-day mood heatmap without rendering the heatmap UI in this change.

#### Scenario: Store heatmap-compatible timestamp fields on entry creation
- **WHEN** a mood entry is created
- **THEN** the persisted record stores full timestamp metadata (including ISO timestamp, local `YYYY-MM-DD` date, day of week, and hour of day) so a future heatmap can aggregate by day of week and hour of day

#### Scenario: Recover gracefully from missing or corrupted localStorage data
- **GIVEN** browser `localStorage` has no saved mood data or contains malformed JSON or invalid mood records
- **WHEN** the application loads mood state
- **THEN** the system initializes cleanly to an empty or sanitized mood state without crashing

#### Scenario: Scope boundaries keep heatmap UI, full journaling UI, and backend out of scope
- **WHEN** the user interacts with the mood tracker
- **THEN** no day-of-week by hour-of-day mood heatmap component, multi-page journaling UI, or live external AI API call is rendered; mood entries persist in the user's RLS-protected Supabase `mood_entries` table with a `localStorage` read cache
