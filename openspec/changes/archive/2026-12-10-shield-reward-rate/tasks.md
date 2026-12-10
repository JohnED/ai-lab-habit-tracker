# Tasks

## 1. Domain Reward Rate Update

- [x] 1.1 Export `SHIELD_MILESTONES_PER_SHIELD = 2` in `src/domain/types.ts` and update `evaluateStreaksAndShields` in `src/domain/streaks.ts` to require `SHIELD_MILESTONES_PER_SHIELD` qualifying habit milestones per `+1` central Shield (capped at `MAX_SHIELDS = 8`).
- [x] 1.2 Update and expand unit tests in `src/domain/habits.test.ts` to verify 1 milestone → 0 Shields, 2 milestones → 1 Shield, 3 milestones → 1 Shield, 4 milestones → 2 Shields, 9 milestones → 4 Shields, the 8-Shield cap, and existing auto-deduction & prioritization behavior.

## 2. UI Tooltip & End-to-End Test Updates

- [x] 2.1 Update the Shield pool tooltip in `src/components/DateNav.tsx` to reference `SHIELD_MILESTONES_PER_SHIELD` and `SHIELD_EARN_STREAK_DAYS`.
- [x] 2.2 Update Shield-earning test setups in `src/storage/localStorage.test.ts`, `src/components/DayBoard.test.tsx`, and `src/App.test.tsx` for the 2-milestones-per-Shield rule, and verify `npm run check` (lint, format:check, typecheck, test, build) passes cleanly.
