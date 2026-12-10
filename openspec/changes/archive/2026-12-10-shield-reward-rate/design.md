# Design: Shield Reward Rate (1 Shield per 2 Qualifying Habit Milestones)

## Context

In `src/domain/streaks.ts`, `evaluateStreaksAndShields(state, today)` walks chronologically from the earliest relevant date through `today`. Currently, whenever a habit's streak hits a multiple of `SHIELD_EARN_STREAK_DAYS` (`nextStreak % SHIELD_EARN_STREAK_DAYS === 0`), `shieldCount` increments immediately by `1` (capped at `MAX_SHIELDS = 8`). With 9 active habits hitting their milestone, `shieldCount` would hit 9 (clamped to 8).

## Goals / Non-Goals

**Goals:**
- Pace Shield rewards so **every 2 qualifying habit milestones** earn `+1` central Shield (`SHIELD_MILESTONES_PER_SHIELD = 2`).
- Keep both `SHIELD_EARN_STREAK_DAYS` and `SHIELD_MILESTONES_PER_SHIELD` as exported constants in `src/domain/types.ts` so tuning either parameter later is a single-line change.
- Preserve deterministic chronological replay and backward-compatible `localStorage` persistence with zero schema migration.

**Non-Goals:**
- Changing auto-deduction rules, `MAX_SHIELDS = 8`, `SHIELD_EARN_STREAK_DAYS = 2`, or per-habit streak badge display.
- Adding a separate UI progress bar for partial milestones (the existing header Shield badge and updated tooltip suffice).

## Decisions

### 1. Rolling milestone counter in `evaluateStreaksAndShields`
- Export `SHIELD_MILESTONES_PER_SHIELD = 2` in `src/domain/types.ts` (re-exported via `src/domain/habits.ts`).
- Maintain `pendingMilestones = 0` inside `evaluateStreaksAndShields(state, today)`:
  ```ts
  if (nextStreak % SHIELD_EARN_STREAK_DAYS === 0) {
    pendingMilestones += 1;
    if (pendingMilestones >= SHIELD_MILESTONES_PER_SHIELD) {
      pendingMilestones -= SHIELD_MILESTONES_PER_SHIELD;
      shieldCount = Math.min(MAX_SHIELDS, shieldCount + 1);
    }
  }
  ```
- **Why a rolling milestone counter instead of resetting per day?**
  - Same-day behavior matches the user's exact examples: 2 habits → 1 Shield, 3 habits → 1 Shield, 4 habits → 2 Shields, 9 habits → 4 Shields.
  - Across days, habits on staggered weekday schedules (e.g., Mon/Wed/Fri vs. Tue/Thu) and users with a single habit can still accumulate 2 qualifying milestones and earn Shields fairly without losing progress at midnight.
  - When `shieldCount` is already at `MAX_SHIELDS = 8`, `Math.min(MAX_SHIELDS, shieldCount + 1)` keeps the cap intact and resets `pendingMilestones` cleanly so excess milestones don't bank above the cap.

### 2. Header tooltip update
- In `src/components/DateNav.tsx`, update the `title` attribute on `[data-testid="shield-pool"]` using both `SHIELD_MILESTONES_PER_SHIELD` and `SHIELD_EARN_STREAK_DAYS`:
  `Earn +1 shield for every ${SHIELD_MILESTONES_PER_SHIELD} habit milestones (${SHIELD_EARN_STREAK_DAYS} consecutive full days each, max ${MAX_SHIELDS}). Auto-protects missed days.`

## Risks / Trade-offs

- **Existing tests:** Tests in `habits.test.ts`, `localStorage.test.ts`, `DayBoard.test.tsx`, and `App.test.tsx` that previously earned 1 Shield from a single habit completing 2 days will need to complete 2 qualifying milestones (e.g., 2 habits × 2 days, or 1 habit × 4 days) to earn 1 Shield. Updating those tests directly verifies the new reward rate.
