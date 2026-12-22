# habit-categories Spec Delta

## MODIFIED Requirements

### Requirement: Backward-compatible category persistence
The system SHALL persist custom categories and habit category assignments in the authenticated user's Supabase Postgres tables (with a browser `localStorage` read cache) and SHALL load previously saved tracker state without category fields cleanly.

#### Scenario: Load legacy saved habits without categories
- **WHEN** the app loads `localStorage` state saved before categories existed (no `categories` list and no `category` field on habits)
- **THEN** all existing habits, overrides, and completions load intact, starter categories are populated, and existing habits appear under `Uncategorized`

#### Scenario: Reload preserves custom categories and assignments
- **WHEN** the user creates a custom category, assigns it to a habit, and reloads the page
- **THEN** the custom category remains in the category list and the habit remains grouped under it
