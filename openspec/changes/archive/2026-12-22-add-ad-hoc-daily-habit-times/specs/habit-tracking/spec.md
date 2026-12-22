## MODIFIED Requirements

### Requirement: Multi-instance daily check-off slots
The system SHALL render one individually checkable slot for each unit of a habit's effective daily target (base target `N` plus any single-day ad hoc extra slots) on active days, SHALL render a dashed circular `+` control next to slots on standard habit cards for single-day additions, and SHALL keep built-in system habit slots (such as `Log Mood` and `Log Migraine`) read-only without a `+` control.

#### Scenario: Check off instances for a 4x/day habit
- **WHEN** the user checks two of the four slots for a `4x/day` habit on the selected day
- **THEN** two slots appear completed, two remain incomplete, and the habit shows `2 / 4` progress

#### Scenario: Uncheck a completed instance
- **WHEN** the user clicks an already completed slot for a habit
- **THEN** the slot toggles back to incomplete and the habit's completed count decreases by `1`

#### Scenario: Built-in Mood Habit slots are read-only
- **WHEN** the user views the built-in Mood Habit card on any date
- **THEN** its slots reflect recorded moods for that date and are disabled against manual toggling

#### Scenario: Built-in auto-tracked system habits omit the ad hoc plus control
- **WHEN** the user views the built-in `Log Mood` or `Log Migraine` habit card on any date
- **THEN** no dashed `+` ad hoc slot control is rendered on the card and manual ad hoc slot additions or removals for that built-in habit are rejected

### Requirement: Cloud persistence with local read cache
The system SHALL persist habits (categories, notes, target history, inactive periods), per-date schedule overrides, per-date ad hoc extra targets, daily completions, and the central Shield ledger across reloads, and SHALL load pre-existing payloads without ad hoc extra targets cleanly without data loss or retroactive mutation.

#### Scenario: Reload preserves habits and check-offs
- **WHEN** the user creates a habit, checks off two instances, and reloads the browser page
- **THEN** the habit, its checked slots, and its visual history remain intact

#### Scenario: Reload preserves single-day ad hoc extra slots without altering other dates
- **GIVEN** a standard habit has a recurring daily target of `2` and the user adds `1` ad hoc extra slot on Today and checks off `3` slots
- **WHEN** the user reloads the browser page
- **THEN** Today retains all `3` checked slots (`3 / 3`) while yesterday and tomorrow remain at the recurring target of `2`

#### Scenario: Pre-existing persisted payloads without ad hoc extra targets load without data loss or retroactive mutation
- **GIVEN** browser storage or a versioned JSON backup contains pre-existing habits, historical completions, target history, schedule overrides, and Shields without any per-date ad hoc extra targets field
- **WHEN** the application loads that persisted state or restores that backup
- **THEN** all pre-existing habits, historical completion counts, targets, overrides, and Shields load intact without error or retroactive mutation, and every date defaults to `0` ad hoc extra slots

### Requirement: Date navigation, backfilling, and bounded future planning
The system SHALL default to the current local date on load and SHALL allow navigating to past dates (to inspect or backfill check-offs) and to future dates up to 30 days ahead of Today via navigation controls or the heatmap. On future dates, check-off slots SHALL remain disabled while planning actions (add, edit, move, skip, reorder, bonus days, and ad hoc extra slots) remain available and persist without altering past records.

#### Scenario: Navigate to yesterday to backfill a missed check-off
- **WHEN** the user navigates from Today to the previous day and checks off a scheduled habit slot
- **THEN** the completion is saved for that past date and reflected in the history heatmap

#### Scenario: Navigate up to 30 days ahead of Today without allowing early check-offs
- **WHEN** the user navigates forward from Today to a future date within 30 days ahead
- **THEN** the selected future date is clearly indicated with an `Upcoming` badge, the `Today` control returns to Today, `Next >` disables at 30 days ahead, and check-off slots on future dates are disabled while planning actions (add, edit, move, skip, reorder, bonus day, and ad hoc extra slots) remain available

#### Scenario: Add or edit a habit on a selected future date
- **GIVEN** the user is viewing a selected future date within 30 days ahead
- **WHEN** the user adds a new habit or edits an existing habit's details or daily target on that date
- **THEN** the change takes effect from that future date and persists in cloud storage and the local cache without altering past dates' records

## ADDED Requirements

### Requirement: Ad hoc single-day extra daily target slots
The system SHALL render a dashed circular `+` button next to slots on scheduled standard habit cards (with no `−` control on the card face) to add one unchecked slot per click for that date only, raising that day's effective target across completion, heatmap, streaks, and Shields without altering recurring targets or other dates, and SHALL provide Edit-modal controls to remove extra slots for the selected date.

#### Scenario: Add an unchecked ad hoc slot for the selected day only
- **GIVEN** a standard habit "Drink Water" is scheduled on Today with a recurring `Times per day` target of `1` and its single slot is checked (`1 / 1`)
- **WHEN** the user clicks the dashed `+` circle next to the checkbox on Today's habit card
- **THEN** Today's card displays `2` checkable slots (the first checked and the newly added second slot unchecked) with progress `1 / 2` and no `−` control on the card face
- **AND** navigating to yesterday or tomorrow still displays the habit's recurring target of `1` slot without mutating `Times per day`

#### Scenario: Ad hoc extra slots count toward completion, heatmap ratios, streaks, and Shields
- **GIVEN** a standard habit has a recurring daily target of `1`, an active streak, `0` central Shields available, and `1` ad hoc extra slot added on a past scheduled day (`effective target = 2`)
- **WHEN** only `1` of the `2` slots is checked on that past day
- **THEN** that day counts as `1 / 2` partial progress in the daily summary and 12-week heatmap and does not satisfy full target for streak evaluation
- **AND** checking the second slot brings that day to `2 / 2` full completion and restores consecutive streak credit without altering other dates' historical records

#### Scenario: Plan ad hoc extra slots on a future date
- **GIVEN** the user navigates to a future date within 30 days ahead where a standard habit with recurring target `2` is scheduled
- **WHEN** the user clicks the dashed `+` circle on that future date's habit card
- **THEN** the card displays `3` disabled check-off slots (`0 / 3`) for that future date and persists across reload while Today and past dates remain untouched at target `2`

#### Scenario: Remove ad hoc extra slots for the selected day via the Edit Habit modal
- **GIVEN** a standard habit with recurring target `2` has `2` ad hoc extra slots added on Today (`4` slots shown on Today's card) and has no `−` button on the card face
- **WHEN** the user clicks `Edit` on Today's habit card and removes `1` extra time (or removes all extra times) for Today inside the Edit Habit modal
- **THEN** Today's effective target and rendered slots decrease accordingly (to `3` slots after removing `1`, or back to `2` slots after removing all) and persist across reload
- **AND** the habit's recurring `Times per day` (`2`) and all historical records on other dates remain untouched
