# unified-journal Spec Delta

## MODIFIED Requirements

### Requirement: Client-Side Journal Persistence and Backwards Compatibility
The system SHALL persist standalone journal entries in the authenticated user's Supabase Postgres `journal_entries` table (protected by RLS and synced via Realtime) backed by a browser `localStorage` read cache behind the storage boundary with versioned schema metadata and safe recovery from missing or corrupted payloads, preserving all existing Habit, Mood, Stress, and Migraine records without loss or retroactive mutation.

#### Scenario: Hydrate legacy localStorage payload without journal data
- **GIVEN** browser `localStorage` or a legacy backup contains existing habits, mood, stress, and migraine records from prior versions without a journal store
- **WHEN** the application loads
- **THEN** the application initializes an empty standalone journal collection without error and populates the Journal feed newest-first from existing tracker notes without mutating prior records

#### Scenario: Recover gracefully from corrupted journal storage
- **GIVEN** browser `localStorage` contains malformed JSON or invalid journal entry records
- **WHEN** the application loads journal state
- **THEN** the system initializes cleanly to an empty or sanitized journal state without crashing or affecting habit, mood, stress, or migraine records
