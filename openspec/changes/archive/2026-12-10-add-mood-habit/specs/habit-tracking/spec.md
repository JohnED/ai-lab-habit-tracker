# Spec Delta

## MODIFIED Requirements

### Requirement: Habit editing and deletion
The system SHALL allow the user to edit an existing habit's name, daily target count (increasing or decreasing times per day without modifying or deleting existing historic completion records), or recurring weekday schedule, and to delete an existing habit after confirmation, except for built-in system habits (such as the Mood Habit), which SHALL restrict editing to permitted fields (daily minimum target, category, and optional note) and SHALL NOT be deletable.

#### Scenario: Edit a habit's daily target
- **WHEN** the user updates an existing habit's daily target from `2` to `3`
- **THEN** the system updates the habit's daily target for current and upcoming days (`3` checkable slots) while preserving all existing historic completion records and their prior targets unchanged

#### Scenario: Decrease times per day preserves past completion counts
- **GIVEN** a habit has a historic day where the user completed it `3` times
- **WHEN** the user decreases the habit's times per day (for example, to `2` or `1`)
- **THEN** the existing historic record of `3` completions on that past date is preserved without deletion or retroactive mutation

#### Scenario: Delete a habit with confirmation
- **WHEN** the user initiates deletion of a habit and confirms the prompt
- **THEN** the system removes the habit and its associated daily logs and overrides from the tracker

#### Scenario: Restrict editing and prevent deletion of the built-in Mood Habit
- **WHEN** the user opens edit controls for the built-in Mood Habit
- **THEN** the user can edit its minimum daily target, category, and optional note, while renaming, weekday editing, and deleting are disabled/unavailable

### Requirement: Multi-instance daily check-off slots
The system SHALL render one individually checkable slot for each unit of a habit's daily target (`N`) on every day the habit is active, and SHALL allow toggling slots between checked and unchecked states for standard habits while rendering read-only auto-tracked slots for built-in system habits driven by linked records (such as the Mood Habit).

#### Scenario: Check off instances for a 4x/day habit
- **WHEN** the user checks two of the four slots for a `4x/day` habit on the selected day
- **THEN** two slots appear completed, two remain incomplete, and the habit shows `2 / 4` progress

#### Scenario: Uncheck a completed instance
- **WHEN** the user clicks an already completed slot for a habit
- **THEN** the slot toggles back to incomplete and the habit's completed count decreases by `1`

#### Scenario: Built-in Mood Habit slots are read-only
- **WHEN** the user views the built-in Mood Habit card on any date
- **THEN** its slots reflect recorded moods for that date and are disabled against manual toggling

### Requirement: Habit Shields (Earned Freeze & Auto-Deduction)
The system SHALL maintain a central pool of Shields (capped at 8) persisted in `localStorage`, earning 1 Shield per 2 qualifying habit streak milestones (multiples of `SHIELD_EARN_STREAK_DAYS`, currently `2`), and automatically deducting Shields on missed past days for active-streak habits, except earn-only built-in habits (such as the Mood Habit) which earn milestones without consuming Shields.

#### Scenario: Earn a shield after consecutive full completions
- **GIVEN** the central Shield pool holds fewer than the maximum 8 Shields
- **WHEN** 2 qualifying habit streak milestones are reached (for example, 2 habits each completing `SHIELD_EARN_STREAK_DAYS` consecutive scheduled days at full target)
- **THEN** the central Shield count increases by 1 (up to the maximum cap of 8) and persists in `localStorage`

#### Scenario: Partial milestone pairs do not award an extra Shield until the next pair completes
- **GIVEN** the central Shield pool starts at 0 Shields
- **WHEN** 3 habits reach `SHIELD_EARN_STREAK_DAYS` consecutive scheduled full-target days
- **THEN** the central Shield count is 1 (with 1 qualifying milestone carried toward the next Shield)
- **AND** when a 4th qualifying habit streak milestone is reached, the central Shield count increases to 2

#### Scenario: Automatic deduction protects a missed day
- **GIVEN** the central Shield pool has at least 1 Shield available and a habit has an active streak of at least 1 day
- **WHEN** a scheduled day before Today ends with incomplete progress (`completed < target`) for that habit
- **THEN** 1 Shield is automatically deducted from the central pool, the missed day is marked as shield-protected, the habit retains its streak badge, and existing completion history is not altered

#### Scenario: Prioritize longest active streak when multiple habits miss the same day
- **GIVEN** multiple habits with active streaks miss the same past scheduled day and fewer Shields remain than missed habits
- **WHEN** automatic Shield deduction runs for that day
- **THEN** Shields are assigned to the habits with the longest active streak first (breaking ties by card display order), and unprotected habits reset their streak to 0

#### Scenario: Do not spend a Shield on a habit without an active streak
- **GIVEN** the central Shield pool has at least 1 Shield available and a habit currently has a 0-day streak
- **WHEN** a scheduled day before Today ends with incomplete progress for that habit
- **THEN** no Shield is deducted for that habit

#### Scenario: Respect maximum Shield cap
- **GIVEN** the central Shield pool already holds the maximum 8 Shields
- **WHEN** additional pairs of qualifying habit streak milestones are completed
- **THEN** the central Shield count remains at 8 without exceeding the cap

#### Scenario: Built-in Mood Habit earns Shield milestones without consuming Shields on missed days
- **GIVEN** the central Shield pool has at least 1 Shield available and the Mood Habit has an active streak
- **WHEN** the Mood Habit misses a past day (`recorded moods < daily minimum`)
- **THEN** the Mood Habit's streak resets to `0` and no Shield is deducted from the central pool

### Requirement: Skip an everyday habit with optional Shield protection
The system SHALL allow skipping a standard everyday habit (`weekdays.length === 7`) for a specific date after confirmation (excluding always-active built-in habits such as the Mood Habit), optionally spending 1 central Shield to protect an active streak on Today or past dates, moving it to a collapsible "Skipped" section, and allowing restoration to its original position with Shield refund and partial check-offs preserved.

#### Scenario: Skip an everyday habit using a Shield to preserve its streak
- **GIVEN** an everyday habit has an active streak (`>= 1`) and the central Shield pool has at least 1 Shield available on Today or a past date
- **WHEN** the user clicks "Skip" on that habit, views the confirmation prompt, and chooses to skip using a Shield
- **THEN** the habit is removed from the main board for that day and appears in the collapsible "Skipped" section at the bottom of the page with a Shielded indicator
- **AND** 1 Shield is deducted from the central pool, the habit's streak is preserved, and the change persists in `localStorage`

#### Scenario: Skip an everyday habit without using a Shield
- **GIVEN** an everyday habit is scheduled on the selected day
- **WHEN** the user clicks "Skip" and confirms skipping without a Shield
- **THEN** the habit is removed from the main board for that day and appears in the collapsible "Skipped" section
- **AND** no Shield is deducted from the central pool and the habit's streak resets to 0 for that day

#### Scenario: Skip confirmation when no Shield is available, streak is 0, or viewing a future date
- **GIVEN** an everyday habit is scheduled on the selected day and either no Shields are available, the habit has a 0-day streak, or the user is viewing a future date
- **WHEN** the user clicks "Skip" on that habit
- **THEN** the confirmation prompt does not offer spending a Shield (warning of a streak reset only when an active streak is at risk on Today or a past date) and allows confirming the skip without a Shield

#### Scenario: Restore a skipped habit to its original position and return any used Shield
- **GIVEN** an everyday habit was skipped for the selected day (with or without a Shield) and appears in the collapsible "Skipped" section
- **WHEN** the user restores the habit from the "Skipped" section
- **THEN** the habit returns to the main board in its exact original card position with any partial same-day check-offs preserved
- **AND** if a Shield was used for that skip, the Shield is returned to the central pool

#### Scenario: Skipped habits appear in their original position on other days
- **GIVEN** an everyday habit was skipped on one date
- **WHEN** the user navigates to the next scheduled day
- **THEN** the habit appears on the main board in its original card position

#### Scenario: Built-in Mood Habit cannot be skipped
- **WHEN** the user views the built-in Mood Habit card on any date
- **THEN** the "Skip" control is not available and skipping the Mood Habit is blocked
