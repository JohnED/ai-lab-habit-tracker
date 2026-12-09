# Tasks

## 1. Domain Streak & Shield Engine

- [x] 1.1 Add `SHIELD_EARN_STREAK_DAYS = 2`, `MAX_SHIELDS = 8`, `ShieldLedger`, and optional `shields?: ShieldLedger` on `TrackerState` in `src/domain/types.ts`, and create `src/domain/streaks.ts` (re-exported via `src/domain/habits.ts`) implementing `evaluateStreaksAndShields(state, today)` and `reconcileShields(state, today)` with per-habit 2-day milestone earning (via `SHIELD_EARN_STREAK_DAYS`), 8-shield cap, active-streak-only auto-deduction on missed past days (`d < today`), and longest-streak-first (card-order tie-break) prioritization.
- [x] 1.2 Add unit tests in `src/domain/habits.test.ts` covering streak counting (including off-schedule, paused, and moved-out days), earning +1 Shield every `SHIELD_EARN_STREAK_DAYS` (2) consecutive full days, respecting the 8-shield cap, auto-deducting a Shield on a missed past day without altering `completions`, skipping Shield deduction for 0-day streaks, longest-streak-first prioritization on multi-habit misses, and losing the streak badge when 0 Shields remain.

## 2. Storage Sanitization & Hook Reconciliation

- [x] 2.1 Update `src/storage/localStorage.ts` (`parseTrackerState`) and `src/domain/schedule.ts` (`createEmptyTrackerState`, `deleteHabit`) to persist and sanitize `shields` cleanly while remaining backward-compatible with existing v1 payloads, and add storage tests in `src/storage/localStorage.test.ts`.
- [x] 2.2 Update `src/hooks/useHabitTracker.ts` to accept an optional `today` parameter and run `reconcileShields` on initialization, after mutations, and when `today` advances so Shield counts and protected days stay synchronized and persisted in `localStorage`.

## 3. UI Indicators & End-to-End Verification

- [x] 3.1 Update `src/components/DateNav.tsx` (and `.module.css`) to display the central Shield pool badge (`shieldCount / MAX_SHIELDS`), and update `src/components/HabitRow.tsx`, `src/components/DayBoard.tsx`, and `src/App.tsx` (plus CSS modules) to display per-habit streak badges when `streak > 0` and a `Shielded` badge when viewing a shield-protected day.
- [x] 3.2 Add component tests in `src/components/DateNav.test.tsx` and `src/components/DayBoard.test.tsx`, add end-to-end tests in `src/App.test.tsx` verifying earning a Shield on day 2 (`SHIELD_EARN_STREAK_DAYS`), auto-deduction across a missed day with persistence across reload, losing the streak badge with 0 Shields, and respecting the 8-shield cap, and verify `npm run check` passes cleanly.
