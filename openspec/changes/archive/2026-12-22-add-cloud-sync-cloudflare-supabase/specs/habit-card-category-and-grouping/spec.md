# habit-card-category-and-grouping Spec Delta

## MODIFIED Requirements

### Requirement: Persisted grouping view preference
The system SHALL persist the user's `Group by category` toggle preference in Supabase Postgres (`user_preferences.group_by_category`) backed by a browser `localStorage` read cache across reloads and devices, and SHALL fall back safely to ungrouped when storage is unavailable or invalid.

#### Scenario: Grouping preference survives page reload
- **WHEN** the user enables `Group by category` and reloads the browser page
- **THEN** the day board remains in category-grouped view
