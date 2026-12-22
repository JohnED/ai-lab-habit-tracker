# habit-lifecycle Spec Delta

## MODIFIED Requirements

### Requirement: Backward-compatible lifecycle persistence
The system SHALL persist habit pause and end periods in the authenticated user's Supabase Postgres `habits` table (with a browser `localStorage` read cache) across page reloads and devices and SHALL load previously saved habits without lifecycle fields as active.

#### Scenario: Reload preserves paused and ended states
- **WHEN** the user pauses one habit with a resume date, ends another habit, and reloads the page
- **THEN** both habits retain their paused/ended statuses, resume dates, and historical completions
