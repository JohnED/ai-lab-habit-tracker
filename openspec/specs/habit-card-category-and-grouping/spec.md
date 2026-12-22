# habit-card-category-and-grouping Specification
## Purpose

Displays each categorized habit's category directly on its card and lets users toggle the day check-off board between an ungrouped grid (default) and category-grouped sections with local persistence.

## Requirements
### Requirement: Category badge on habit cards
The system SHALL display a compact category badge on each habit card that has an assigned category, and SHALL omit the category badge on uncategorized habits.

#### Scenario: Categorized habit shows its category badge
- **WHEN** a habit assigned to `Fitness` is rendered on the day board
- **THEN** its habit card displays a `Fitness` category badge

#### Scenario: Uncategorized habit omits the category badge
- **WHEN** a habit with no assigned category is rendered on the day board
- **THEN** its habit card does not render a category badge

### Requirement: Ungrouped default day board with grouping toggle
The system SHALL display scheduled habits on the day check-off board in a single ungrouped grid by default on first visit, and SHALL provide a `Group by category` toggle control on the board to switch between ungrouped and category-grouped views.

#### Scenario: Default ungrouped board shows all scheduled habits in one grid
- **WHEN** the user visits the day board with no saved grouping preference and has scheduled habits across multiple categories
- **THEN** all scheduled habits render together in a single ungrouped grid without category section headings

#### Scenario: Enable grouping by category
- **WHEN** the user turns on the `Group by category` toggle
- **THEN** scheduled habits rearrange into category-headed sections (`state.categories` order, `Uncategorized` last, omitting empty categories)

#### Scenario: Disable grouping by category
- **WHEN** grouping is enabled and the user turns off the `Group by category` toggle
- **THEN** category section headings are removed and all scheduled habits return to a single ungrouped grid

### Requirement: Persisted grouping view preference
The system SHALL persist the user's `Group by category` toggle preference in Supabase Postgres (`user_preferences.group_by_category`) backed by a browser `localStorage` read cache across reloads and devices, and SHALL fall back safely to ungrouped when storage is unavailable or invalid.

#### Scenario: Grouping preference survives page reload
- **WHEN** the user enables `Group by category` and reloads the browser page
- **THEN** the day board remains in category-grouped view
