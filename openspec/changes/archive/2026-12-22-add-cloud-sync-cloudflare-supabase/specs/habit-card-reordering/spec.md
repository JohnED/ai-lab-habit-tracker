# habit-card-reordering Spec Delta

## MODIFIED Requirements

### Requirement: Persistent card order across dates and reloads
The system SHALL remember the user's reordered habit positions across date navigation, reloads, and signed-in devices via Supabase Postgres (`habits.sort_order`) with a browser `localStorage` read cache.

#### Scenario: Card order persists after reload
- **WHEN** the user reorders habits from `[A, B, C]` to `[C, A, B]` and reloads the page
- **THEN** the day board renders `[C, A, B]` in the remembered order
