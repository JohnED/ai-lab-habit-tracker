# habit-card-reordering Specification
## Purpose

Allows users to reorder habit cards on the day check-off board via drag-and-drop or accessible move controls so related habits can sit side by side, with the chosen order persisted across dates and browser reloads.

## Requirements
### Requirement: Drag-and-drop habit card reordering
The system SHALL allow the user to drag a scheduled habit card and drop it onto another scheduled habit card to move it to that position without altering its completions, schedule, or category.

#### Scenario: Drag a habit card to sit beside a related habit
- **WHEN** the day board shows habits in order `[A, B, C]` in ungrouped mode and the user drags `C` onto `A`
- **THEN** the board reorders to `[C, A, B]` and all existing check-offs and schedules remain intact

### Requirement: Accessible move-earlier and move-later card controls
The system SHALL provide subtle move-earlier and move-later controls on each habit card so users can reorder cards using a keyboard or touch screen, disabling move-earlier on the first visible card and move-later on the last visible card in its list.

#### Scenario: Move a habit earlier using the card control
- **WHEN** the day board shows `[A, B, C]` and the user activates the move-earlier control on `C`
- **THEN** `C` swaps ahead of `B`, resulting in `[A, C, B]`

#### Scenario: Boundary controls are disabled at list ends
- **WHEN** the day board shows `[A, B, C]`
- **THEN** the move-earlier control on `A` is disabled and the move-later control on `C` is disabled

### Requirement: Category-scoped reordering when grouped
The system SHALL restrict drag-and-drop and move controls to reorder cards within the same category group when `Group by category` is enabled, without changing any habit's assigned category.

#### Scenario: Reorder within a category group
- **WHEN** `Group by category` is enabled and `Fitness` contains `[Run, Stretch]` while `Health` contains `[Water]`
- **THEN** moving `Stretch` earlier reorders `Fitness` to `[Stretch, Run]` while leaving `Health` and all category assignments unchanged

#### Scenario: Ignore cross-category drop in grouped mode
- **WHEN** `Group by category` is enabled and the user drags a card from `Fitness` and drops it onto a card in `Health`
- **THEN** neither habit's category changes and no cross-category reorder occurs

### Requirement: Persistent card order across dates and reloads
The system SHALL remember the user's reordered habit positions across date navigation, reloads, and signed-in devices via Supabase Postgres (`habits.sort_order`) with a browser `localStorage` read cache.

#### Scenario: Card order persists after reload
- **WHEN** the user reorders habits from `[A, B, C]` to `[C, A, B]` and reloads the page
- **THEN** the day board renders `[C, A, B]` in the remembered order
