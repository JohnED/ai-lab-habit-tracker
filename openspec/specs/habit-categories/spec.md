# habit-categories Specification
## Purpose

Allows users to organize habits into optional starter or custom categories, view scheduled habits grouped by category on the day board, and filter heatmap history by category.

## Requirements

### Requirement: Starter and custom category list
The system SHALL provide a default starter set of categories (`Fitness`, `Mental Well-being`, `Health`, `Productivity`) and SHALL allow users to create custom non-empty category names without case-insensitive duplicates.

#### Scenario: Starter categories are available on initial load
- **WHEN** the user opens the create or edit habit form for the first time
- **THEN** the category selector includes `Fitness`, `Mental Well-being`, `Health`, and `Productivity`, along with an uncategorized (`None`) option

#### Scenario: Create a custom category inline
- **WHEN** the user enters a new category name such as `Creative` in the habit form and adds it
- **THEN** `Creative` is saved to the category list, selected for the habit being created or edited, and remains available for future habits

#### Scenario: Prevent duplicate or blank custom categories
- **WHEN** the user attempts to add a blank category name or one that matches an existing category ignoring case and surrounding whitespace (e.g., `fitness`)
- **THEN** the system does not create a duplicate entry and selects the existing category (or shows a validation message when blank)

### Requirement: Optional habit category assignment
The system SHALL allow each habit to have zero or one assigned category, and SHALL allow setting, changing, or clearing a habit's category when creating or editing the habit.

#### Scenario: Create a habit with a category
- **WHEN** the user creates a habit named "Run" and selects the `Fitness` category
- **THEN** the habit is stored with category `Fitness`

#### Scenario: Create a habit without a category
- **WHEN** the user creates a habit named "Drink Water" without selecting a category
- **THEN** the habit is created successfully with no assigned category

#### Scenario: Change or clear an existing habit's category
- **WHEN** the user edits an existing habit and changes its category from `Fitness` to `Health` or clears it to `None`
- **THEN** the habit's stored category updates immediately without losing existing check-offs or schedule overrides

### Requirement: Category-grouped day check-off board
The system SHALL group scheduled habits on the day check-off board under category section headings whenever `Group by category` is enabled, placing habits without a category under an `Uncategorized` heading (last), and SHALL omit empty category headings for the selected day. When `Group by category` is disabled (the default on first visit), scheduled habits render in a single ungrouped grid as specified in `habit-card-category-and-grouping`.

#### Scenario: Group scheduled habits under category headings
- **WHEN** `Group by category` is enabled and the selected day has scheduled habits in `Fitness`, `Mental Well-being`, and no category
- **THEN** the day board renders distinct sections for `Fitness`, `Mental Well-being`, and `Uncategorized` (placed last), each containing only its scheduled habits for that day

#### Scenario: Hide categories with no scheduled habits on the selected day
- **WHEN** `Group by category` is enabled and no habits in `Productivity` are scheduled on the selected day
- **THEN** no `Productivity` heading is rendered on the day board for that day

### Requirement: Category filtering in the history heatmap
The system SHALL allow filtering the 12-week completion heatmap by any category in addition to `All Habits` and individual habits.

#### Scenario: Filter heatmap by a category
- **WHEN** the user selects `Fitness` in the heatmap filter
- **THEN** each heatmap cell reflects the combined completion ratio of only the scheduled habits assigned to `Fitness` on that date, and days with no scheduled `Fitness` habits appear in the neutral unscheduled state

#### Scenario: Filter heatmap by Uncategorized when uncategorized habits exist
- **WHEN** the user has at least one uncategorized habit and selects `Uncategorized` in the heatmap filter
- **THEN** the heatmap aggregates only habits with no assigned category

### Requirement: Backward-compatible category persistence
The system SHALL persist custom categories and habit category assignments in the authenticated user's Supabase Postgres tables (with a browser `localStorage` read cache) and SHALL load previously saved tracker state without category fields cleanly.

#### Scenario: Load legacy saved habits without categories
- **WHEN** the app loads `localStorage` state saved before categories existed (no `categories` list and no `category` field on habits)
- **THEN** all existing habits, overrides, and completions load intact, starter categories are populated, and existing habits appear under `Uncategorized`

#### Scenario: Reload preserves custom categories and assignments
- **WHEN** the user creates a custom category, assigns it to a habit, and reloads the page
- **THEN** the custom category remains in the category list and the habit remains grouped under it
