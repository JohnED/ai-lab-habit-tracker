## MODIFIED Requirements

### Requirement: Category-grouped day check-off board
The system SHALL group scheduled habits on the day check-off board under category section headings whenever `Group by category` is enabled, placing habits without a category under an `Uncategorized` heading (last), and SHALL omit empty category headings for the selected day. When `Group by category` is disabled (the default on first visit), scheduled habits render in a single ungrouped grid as specified in `habit-card-category-and-grouping`.

#### Scenario: Group scheduled habits under category headings
- **WHEN** `Group by category` is enabled and the selected day has scheduled habits in `Fitness`, `Mental Well-being`, and no category
- **THEN** the day board renders distinct sections for `Fitness`, `Mental Well-being`, and `Uncategorized` (placed last), each containing only its scheduled habits for that day

#### Scenario: Hide categories with no scheduled habits on the selected day
- **WHEN** `Group by category` is enabled and no habits in `Productivity` are scheduled on the selected day
- **THEN** no `Productivity` heading is rendered on the day board for that day
