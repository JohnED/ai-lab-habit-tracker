## MODIFIED Requirements

### Requirement: Habit Shields (Earned Freeze & Auto-Deduction)

The application MUST maintain a centrally held pool of Shields (capped at 8) persisted in `localStorage`, earning 1 central Shield for every 2 qualifying habit streak milestones (where a habit reaches a multiple of `SHIELD_EARN_STREAK_DAYS` consecutive scheduled full-target days, configurable via `SHIELD_MILESTONES_PER_SHIELD = 2`) and automatically consuming Shields to protect active streaks when a scheduled day is missed.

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
