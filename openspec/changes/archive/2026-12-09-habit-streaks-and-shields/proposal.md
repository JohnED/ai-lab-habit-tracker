# Proposal: Habit Streaks and Central Shields

## Why

Completing habits consistently over time is more motivating when progress is visible as a streak, yet an occasional missed day can be discouraging if it wipes out weeks of effort. Adding per-habit streak badges backed by a shared, earned **Shield** pool rewards consistency every 2 consecutive full-target days (configured via a single constant so it can be increased later after testing) and automatically protects active streaks when a scheduled day is missed.

## What Changes

- **Per-habit streak badges:** Track each habit's active streak of consecutive scheduled full-target days and display a streak badge on its card whenever the streak is at least 1. Missing a scheduled day (logging fewer than the day's required target) without an available Shield resets the streak to 0 and removes the badge.
- **Central Shield pool (max 8):** Maintain a single central pool of Shields shared across all habits, capped at `MAX_SHIELDS = 8`, displayed in the app header (`DateNav`) and persisted in `localStorage`.
- **Earning Shields (every 2 rolling days for testing):** Whenever any habit reaches a multiple of `SHIELD_EARN_STREAK_DAYS` (currently `2` for testing: `2, 4, 6, ...`) consecutive scheduled full-target days, increment the central Shield pool by 1 (up to the cap of 8).
- **Automatic Shield deduction on missed days:** When a scheduled day prior to Today ends with incomplete progress (`completed < target`) for a habit that has an active streak (`>= 1`) and at least 1 Shield is available, automatically deduct 1 Shield, mark that habit-day as shield-protected (retaining the streak without altering completion history), and display a `Shielded` indicator when viewing that day. If multiple habits miss the same day with fewer Shields available, prioritize habits with the longest active streak first (breaking ties by card display order).
- **Non-Goals:**
  - Do NOT allow manual spending, purchasing, or gifting of Shields.
  - Do NOT alter existing completion records when a Shield is earned or deducted.

## Capabilities

### New Capabilities
- None (extends `habit-tracking`).

### Modified Capabilities
- `habit-tracking`: Add per-habit streak badges, a centrally held Shield pool (earned every 2 consecutive full-target days per habit for testing, capped at 8), and automatic Shield deduction to protect missed scheduled days on active streaks.

## Impact

- **Domain (`src/domain/`):** Add `SHIELD_EARN_STREAK_DAYS = 2`, `MAX_SHIELDS = 8`, and `ShieldLedger` to `src/domain/types.ts`; add pure module `src/domain/streaks.ts` (re-exported via `src/domain/habits.ts`) for deterministic chronological streak & Shield evaluation and reconciliation.
- **Storage & Hooks (`src/storage/`, `src/hooks/`):** Persist and sanitize `shields?: ShieldLedger` on `TrackerState` in `src/storage/localStorage.ts` (backward-compatible with existing v1 payloads); reconcile Shields in `useHabitTracker` on state mutations and day rollover (`today`).
- **UI (`src/components/`, `src/App.tsx`):** Show the central Shield count badge in `DateNav.tsx` and per-habit streak / `Shielded` badges on `HabitRow.tsx` (wired through `DayBoard.tsx` and `App.tsx`).
- **Tests:** Add unit tests in `src/domain/habits.test.ts`, storage sanitization tests in `src/storage/localStorage.test.ts`, component tests in `src/components/DateNav.test.tsx` and `src/components/DayBoard.test.tsx`, and end-to-end coverage in `src/App.test.tsx`.
