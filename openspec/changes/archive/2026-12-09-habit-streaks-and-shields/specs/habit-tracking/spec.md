## ADDED Requirements

### Requirement: Per-Habit Streak Badges

The application MUST compute and display a streak badge on each habit card representing its current streak of consecutive scheduled days completed at its full daily target.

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

The application MUST maintain a centrally held pool of Shields (capped at 8) persisted in `localStorage`, earning Shields every 2 consecutive scheduled full-target days per habit (configurable via `SHIELD_EARN_STREAK_DAYS`) and automatically consuming Shields to protect active streaks when a scheduled day is missed.

#### Scenario: Earn a shield after consecutive full completions
- **GIVEN** the central Shield pool holds fewer than the maximum 8 Shields
- **WHEN** the user completes a habit at its full daily target for 2 consecutive scheduled days (or any subsequent multiple of 2)
- **THEN** the central Shield count increases by 1 (up to the maximum cap of 8) and persists in `localStorage`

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
- **WHEN** the user completes additional 2-day consecutive full-target milestones
- **THEN** the central Shield count remains at 8 without exceeding the cap
