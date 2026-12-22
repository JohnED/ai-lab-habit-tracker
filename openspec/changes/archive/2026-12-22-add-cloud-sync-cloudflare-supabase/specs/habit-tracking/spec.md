# habit-tracking Spec Delta

## MODIFIED Requirements

### Requirement: Single-browser persistence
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
