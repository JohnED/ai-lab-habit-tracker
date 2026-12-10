# Proposal: Scale Shield Rewards to 1 Shield per 2 Qualifying Habit Milestones

## Why

Currently, every single habit that reaches a multiple of `SHIELD_EARN_STREAK_DAYS` awards `+1` Shield into the central pool. With several active habits (e.g., 9 qualifying habits in test data), the pool immediately saturates at the `MAX_SHIELDS = 8` cap, making Shields too abundant and reducing the value of streaks. Requiring **2 qualifying habit milestones per Shield** paces Shield accrual sensibly while keeping the central pool fair across all schedules.

## What Changes

- **Add `SHIELD_MILESTONES_PER_SHIELD = 2` constant:** Configure the number of qualifying habit streak milestones required to earn `+1` central Shield in `src/domain/types.ts` alongside `SHIELD_EARN_STREAK_DAYS` and `MAX_SHIELDS`.
- **Update Shield earning rule in `src/domain/streaks.ts`:** Track qualifying habit milestones (each time any habit reaches a multiple of `SHIELD_EARN_STREAK_DAYS` consecutive scheduled full-target days) with a rolling milestone counter. Every `2` qualifying milestones awards `+1` Shield (up to `MAX_SHIELDS = 8`):
  - 1 qualifying habit milestone → `0` Shields (1 milestone carried toward the next Shield)
  - 2 qualifying habit milestones → `1` Shield
  - 3 qualifying habit milestones → `1` Shield (1 milestone carried toward the next Shield)
  - 4 qualifying habit milestones → `2` Shields
  - 9 qualifying habit milestones → `4` Shields (1 milestone carried toward the next Shield)
- **Update tooltip text in `DateNav.tsx`:** Reflect the updated earning rule (`Earn +1 shield for every 2 habit milestones (2 consecutive full days each), max 8`) so the UI accurately communicates how Shields are earned.
- **Update unit, storage, component, and end-to-end tests** to cover the 2-for-1 Shield reward rate (1, 2, 3, 4, and 9 qualifying milestones, plus the 8-Shield cap).

## Capabilities

### New Capabilities
- None (modifies `habit-tracking`).

### Modified Capabilities
- `habit-tracking`: Update `Habit Shields (Earned Freeze & Auto-Deduction)` so 1 central Shield is earned for every 2 qualifying habit streak milestones (`SHIELD_MILESTONES_PER_SHIELD = 2`) instead of 1 per habit milestone.

## Impact

- **Domain (`src/domain/types.ts`, `src/domain/streaks.ts`):** Add `SHIELD_MILESTONES_PER_SHIELD = 2` and accumulate qualifying milestones before awarding `+1` Shield.
- **UI (`src/components/DateNav.tsx`):** Update the Shield pool badge tooltip to mention `SHIELD_MILESTONES_PER_SHIELD`.
- **Tests (`src/domain/habits.test.ts`, `src/storage/localStorage.test.ts`, `src/components/DayBoard.test.tsx`, `src/App.test.tsx`):** Update existing Shield-earning scenarios and add explicit assertions for 1, 2, 3, 4, and 9 qualifying habit milestones.
- **Persistence:** No schema change — `ShieldLedger` (`count`, `protectedDays`) in `localStorage` remains unchanged and automatically reconciles on load.
