# habit-tracking Specification
## Purpose

Defines personal habit management, multi-instance daily check-offs, flexible schedule overrides, visual progress and heatmap displays, and Supabase Postgres persistence with a browser `localStorage` read cache for the habit tracker.

## Requirements

### Requirement: Habit creation with daily frequency and weekday schedule
The system SHALL allow the user to create a habit with a non-empty name, a positive integer daily target count (`N >= 1`), and a recurring schedule of either every day or one or more selected days of the week.

#### Scenario: Create a multi-instance daily habit
- **WHEN** the user submits a new habit named "Drink Water" with a daily target of `4` and schedule set to every day
- **THEN** the system creates the habit, records its creation date, and displays it on scheduled days with `4` checkable slots

#### Scenario: Create a specific-weekday habit
- **WHEN** the user submits a new habit named "Run" with a daily target of `1` and schedule set to Monday, Wednesday, and Friday
- **THEN** the system creates the habit and schedules it only on Mondays, Wednesdays, and Fridays

#### Scenario: Reject invalid habit input
- **WHEN** the user attempts to submit a habit with a blank name, a daily target less than `1`, or zero selected weekdays
- **THEN** the system prevents creation and displays a validation message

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

### Requirement: Move a scheduled occurrence forward or backward
The system SHALL allow the user to move a habit's occurrence from a scheduled date to an unscheduled target date, marking the source date as skipped and the target date as added without altering the recurring weekday schedule. The system SHALL show the "Move day" control only for habits scheduled on specific days of the week (`weekdays.length < 7`) and SHALL NOT show it for everyday habits (`weekdays.length === 7`).

#### Scenario: Move a Wednesday occurrence forward to Thursday
- **WHEN** "Run" is scheduled for Monday, Wednesday, and Friday and the user moves Wednesday's occurrence to Thursday
- **THEN** "Run" no longer appears as scheduled or missed on Wednesday, appears with its checkable slots on Thursday, and retains Monday and Friday as scheduled

#### Scenario: Move a Friday occurrence backward to Thursday
- **WHEN** "Run" is scheduled for Monday, Wednesday, and Friday and the user moves Friday's occurrence backward to Thursday
- **THEN** "Run" no longer appears as scheduled or missed on Friday and appears with its checkable slots on Thursday

#### Scenario: Restrict move target to unscheduled days
- **WHEN** the user chooses a move target date on which the habit is already scheduled
- **THEN** the system prevents stacking duplicate occurrences on that date and indicates the date is already scheduled

#### Scenario: Hide Move day for everyday habits
- **GIVEN** a habit is scheduled every day (all 7 weekdays)
- **WHEN** the user views the habit card on a scheduled day
- **THEN** the "Move day" control is not shown and the "Skip" control is shown instead

### Requirement: Add an extra bonus occurrence on an unscheduled day
The system SHALL allow the user to add an unscheduled habit as a bonus occurrence for a specific date without modifying its recurring weekday schedule, and to remove an added bonus occurrence for that date.

#### Scenario: Add a fourth running day as a bonus occurrence
- **WHEN** "Run" is scheduled for Monday, Wednesday, and Friday and the user views Saturday, opens the off-schedule habits list, and adds "Run" for that day
- **THEN** "Run" appears in Saturday's active list with its checkable slots and Monday, Wednesday, and Friday remain unchanged

#### Scenario: Remove an added bonus occurrence
- **WHEN** the user removes a bonus occurrence from an unscheduled date
- **THEN** the habit returns to the off-schedule list for that date

### Requirement: Visual daily progress and history heatmap
The system SHALL display a visual progress summary for the selected day alongside a multi-week calendar heatmap shaded by daily completion ratio, filterable by `All Habits`, any category (including `Uncategorized`), or any individual habit (including paused and ended habits labeled with their status).

#### Scenario: Shade heatmap days by completion percentage
- **WHEN** the user completes `2` of `4` total scheduled instances on Day A and `4` of `4` on Day B
- **THEN** the heatmap renders Day A with partial-completion shading, Day B with full-completion shading, and shows exact counts on hover/focus

#### Scenario: Exclude days before habit creation or with no scheduled habits
- **WHEN** a habit was created today
- **THEN** earlier dates on the heatmap with no active scheduled habits appear in a neutral unscheduled state rather than as missed days

#### Scenario: Filter heatmap by a single habit
- **WHEN** the user selects a specific habit in the heatmap filter
- **THEN** the heatmap updates to reflect completion ratios and scheduled/unscheduled states for that habit alone

### Requirement: Cloud persistence with local read cache
The system SHALL persist habits (categories, notes, target history, inactive periods), per-date schedule overrides, per-date ad hoc extra targets, daily completions, and the central Shield ledger in the authenticated user's RLS-protected Supabase Postgres tables (synced via Realtime across devices) with a browser `localStorage` read cache, and SHALL load pre-existing payloads without ad hoc extra targets cleanly without data loss or retroactive mutation.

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

### Requirement: Per-Habit Streak Badges
The system SHALL compute and display a streak badge on each habit card representing its current streak of consecutive scheduled days completed at its full daily target.

#### Scenario: Display streak badge after full completions
- **GIVEN** a habit is scheduled and the user logs all required completions (`completed >= target`) for one or more consecutive scheduled days
- **WHEN** the user views the habit card
- **THEN** the card displays a streak badge reflecting the current consecutive full-completion day count
- **AND** off-schedule days, paused days, and moved-out days do not break the streak

#### Scenario: Lose streak badge when a scheduled day is missed without a Shield
- **GIVEN** a habit has an active streak badge and 0 Shields are available in the central pool
- **WHEN** a scheduled day before Today ends with fewer completions than that day's target
- **THEN** the habit's streak resets to 0 and the streak badge is no longer shown

### Requirement: Habit Shields (Earned Freeze & Auto-Deduction)
The system SHALL maintain a central pool of Shields (capped at 8) persisted in cloud storage (with local `localStorage` cache), earning 1 Shield per 2 qualifying habit streak milestones (multiples of `SHIELD_EARN_STREAK_DAYS`, currently `2`), and automatically deducting Shields on missed past days for active-streak habits, except earn-only built-in habits (such as the Mood Habit) which earn milestones without consuming Shields.

#### Scenario: Earn a shield after consecutive full completions
- **GIVEN** the central Shield pool holds fewer than the maximum 8 Shields
- **WHEN** 2 qualifying habit streak milestones are reached (for example, 2 habits each completing `SHIELD_EARN_STREAK_DAYS` consecutive scheduled days at full target)
- **THEN** the central Shield count increases by 1 (up to the maximum cap of 8) and persists in cloud storage and the local cache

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
- **AND** 1 Shield is deducted from the central pool, the habit's streak is preserved, and the change persists in cloud storage and the local cache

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
