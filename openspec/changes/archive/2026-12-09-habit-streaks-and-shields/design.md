# Design: Habit Streaks and Central Shields

## Context

The habit tracker is a client-only React + TypeScript + Vite SPA with pure domain modules under `src/domain/` and versioned `v1` state in `localStorage` (`src/storage/localStorage.ts`). Historical targets (`targetHistory`), inactive periods (`inactivePeriods`), and date overrides (`overrides`) already determine whether a habit is scheduled on any local `YYYY-MM-DD` date (`isHabitScheduledOnDate`) and what its target is (`getHabitTargetOnDate`).

## Goals / Non-Goals

**Goals:**
- Compute per-habit streaks and central Shield pool balances deterministically from schedule, targets, and completion history.
- Award `+1` Shield to the central pool (capped at `MAX_SHIELDS = 8`) each time any habit hits a multiple of `SHIELD_EARN_STREAK_DAYS = 2` (set to 2 for testing; single constant to increase later) consecutive scheduled full-target days.
- Automatically deduct `1` Shield when a past scheduled day (`d < today`) ends with `completed < target` for a habit with an active streak (`>= 1`), freezing the streak without modifying `state.completions`.
- Prioritize longest active streak first (ties broken by `state.habits` card order) when multiple habits miss the same day and fewer Shields remain.
- Persist the central Shield ledger (`count` and `protectedDays`) in `TrackerState` (`localStorage`) in a backward-compatible way.
- Display the central Shield pool in `DateNav` and per-habit streak / `Shielded` badges on `HabitRow`.

**Non-Goals:**
- Manual Shield activation, purchase, or per-habit Shield wallets.
- Changing heatmap color scales or mutating historical `completions` entries when a day is shield-protected.

## Decisions

### 1. Pure chronological evaluation in `src/domain/streaks.ts`
- Add constants to `src/domain/types.ts`:
  - `SHIELD_EARN_STREAK_DAYS = 2` (centralized constant so it can easily be increased to 5+ later)
  - `MAX_SHIELDS = 8`
- Add `ShieldLedger` to `src/domain/types.ts` and optional `shields?: ShieldLedger` to `TrackerState`:
  ```ts
  export interface ShieldLedger {
    count: number;
    protectedDays: Record<string, true>;
  }
  ```
- Implement `evaluateStreaksAndShields(state: TrackerState, today: DateKey): StreakSnapshot` returning `{ shields: ShieldLedger; streaks: Record<string, number> }`:
  1. Find the earliest start date across all habits (`habit.createdAt`) and override/completion keys; if no habits exist or earliest date > `today`, return `{ shields: { count: 0, protectedDays: {} }, streaks: {} }`.
  2. Maintain `streakByHabit: Record<string, number>` (initialized to `0`), `shieldsCount = 0`, and `protectedDays: Record<string, true> = {}`.
  3. Walk chronologically from `earliestDate` through `today` inclusive:
     - **First pass (full completions on day `d`):** For each habit scheduled on `d` (`isHabitScheduledOnDate`), if `countCompletedSlots(completions[entryKey(habit.id, d)]) >= getHabitTargetOnDate(habit, d)`:
       - Increment `streakByHabit[habit.id] += 1`.
       - If `streakByHabit[habit.id] % SHIELD_EARN_STREAK_DAYS === 0`, set `shieldsCount = Math.min(MAX_SHIELDS, shieldsCount + 1)`.
     - **Second pass (missed days, only when `d < today`):** Collect all habits scheduled on `d` with `completed < target` and `streakByHabit[habit.id] >= 1`:
       - Sort candidates by `streakByHabit[habit.id]` descending, breaking ties by `state.habits` index ascending.
       - For each candidate:
         - If `shieldsCount > 0`: decrement `shieldsCount -= 1`, record `protectedDays[entryKey(habit.id, d)] = true`, and retain `streakByHabit[habit.id]` unchanged (frozen — neither lost nor incremented).
         - Else: reset `streakByHabit[habit.id] = 0`.
       - Habits with `streakByHabit[habit.id] === 0` that miss `d` remain at `0` without consuming a Shield.
  4. On `d === today`, incomplete habits are still in progress, so they neither lose their streak nor consume a Shield yet; once fully completed on `today`, they immediately increment their streak and earn a Shield if hitting a `SHIELD_EARN_STREAK_DAYS` milestone.
- Export `reconcileShields(state: TrackerState, today: DateKey): TrackerState`, which updates `state.shields` only if `count` or `protectedDays` actually changed (preserving reference equality when unchanged).
- **Why deterministic replay + persisted `state.shields`?**
  - Persisting `state.shields` in `localStorage` satisfies the persistence requirement and makes the central Shield balance and protected days directly inspectable in stored state.
  - Deterministic replay guarantees that backfilling a missed past day or unchecking a slot stays 100% consistent without double-earning, double-spending, or stale drift.

### 2. Reconciliation lifecycle in `useHabitTracker` and `App`
- Pass `today` into `useHabitTracker(storage, today)` (defaulting `today = getTodayKey()` so existing callers/tests keep working without changes).
- Run `reconcileShields` on initial load, after every state mutation (`commit`), and in a `useEffect` whenever `today` advances (midnight rollover), persisting the updated `state.shields` to `localStorage`.
- In `src/storage/localStorage.ts`, sanitize `raw.shields` inside `parseTrackerState`: clamp `count` to integer `[0, MAX_SHIELDS]`, keep only valid `protectedDays` keys belonging to existing habits with `true` values, and default to `{ count: 0, protectedDays: {} }` when omitted (preserving full v1 backward compatibility).

### 3. UI presentation
- **`DateNav.tsx`:** Accept optional `shieldCount?: number` and render a compact Shield pill (`🛡 {shieldCount} / {MAX_SHIELDS}`) in `.headerActions` with accessible label (`"${shieldCount} of ${MAX_SHIELDS} shields available"`) and explanatory `title` tooltip.
- **`HabitRow.tsx` & `DayBoard.tsx`:**
  - `DayBoard` computes `evaluateStreaksAndShields(state, today)` (memoized by `state` and `today`) and passes `streak={snapshot.streaks[habit.id] ?? 0}` and `isShieldProtected={Boolean(snapshot.shields.protectedDays[entryKey(habit.id, date)])}` to each `HabitRow`.
  - `HabitRow` renders:
    - A streak badge (e.g., `🔥 {streak}d` with `aria-label="${habit.name} streak: ${streak} days"`) in `.titleBlock` / `.meta` whenever `streak > 0`.
    - A `Shielded` badge whenever `isShieldProtected` is true for the currently viewed date.
  - Style badges using `composes:` from `src/styles/shared.module.css` and CSS custom properties from `src/styles/tokens.css` (supporting both light and dark modes).

## Risks / Trade-offs

- **Performance of chronological replay:** Replaying from earliest `createdAt` to `today` is O(habits × days). Even with 30 habits over 2 years (~22k iterations), simple map lookups take < 2ms. Memoizing in `DayBoard` and only recomputing in `useHabitTracker` on state/day changes keeps rendering fast.
- **Deleting a habit that earned Shields:** Because replay derives shields from current habits, deleting a habit removes its past milestones from future replays. This is consistent with how `deleteHabit` already removes all completions and overrides for that habit.
