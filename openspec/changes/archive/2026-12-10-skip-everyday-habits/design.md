# Design: Skip Everyday Habits with Optional Shield Protection

## Context

`HabitRow` currently renders a `Move day` button on every non-bonus habit card, and `DayBoard` places all non-scheduled active habits (including moved-out `kind: 'skip'` habits) into a single `Off-schedule habits` drawer. Everyday habits (`weekdays.length === 7`) cannot be moved to an unscheduled day because every weekday is already scheduled.

## Goals / Non-Goals

**Goals:**
- Distinguish everyday habits (`isEverydayHabit(habit)`) from set-day habits (`weekdays.length < 7`) in domain and UI.
- Replace `Move day` with `Skip` on everyday habits while keeping `Move day` exclusively for set-day habits.
- Provide an inline confirmation popover on `Skip` with explicit options to **Skip & use Shield** (when `shieldCount > 0 && streak > 0 && date <= today`) or **Skip without Shield** (plus `Cancel`).
- Display user-skipped habits for the selected date in a dedicated collapsible **Skipped** drawer at the bottom of `DayBoard`, with a `Restore` action that returns the habit to its original board position and automatically refunds any Shield used.
- Persist skip overrides (`isUserSkip`, `useShield`) in `localStorage` without breaking existing v1 payloads or altering `state.habits` ordering.

**Non-Goals:**
- Allowing `Skip` on set-day habits (those keep `Move day`).
- Clearing partial completion slots on skip (preserving `completions[key]` ensures restoring a habit restores any check-offs logged earlier that day).

## Decisions

### 1. Data model & domain actions (`src/domain/types.ts`, `src/domain/schedule.ts`)
- Add `isEverydayHabit(habit: Pick<Habit, 'weekdays'>): boolean` returning `habit.weekdays.length === ALL_WEEKDAYS.length`.
- Extend `DateOverride`:
  ```ts
  export interface DateOverride {
    kind: OverrideKind;
    sourceDate?: DateKey;
    targetDate?: DateKey;
    isBonus?: boolean;
    isUserSkip?: boolean;
    useShield?: boolean;
  }
  ```
- Add pure domain actions in `src/domain/schedule.ts` (re-exported via `src/domain/habits.ts`):
  - `skipOccurrence(state: TrackerState, habitId: string, date: DateKey, useShield: boolean): StateResult`
    - Validates habit exists, `isEverydayHabit(habit)` is true, and `isHabitScheduledOnDate(habit, date, state.overrides)` is true.
    - Sets `overrides[entryKey(habitId, date)] = { kind: 'skip', isUserSkip: true, ...(useShield ? { useShield: true } : {}) }`.
    - Does not mutate `state.habits` order or `state.completions`.
  - `unskipOccurrence(state: TrackerState, habitId: string, date: DateKey): TrackerState`
    - If `state.overrides[key]?.kind === 'skip' && state.overrides[key]?.isUserSkip`, deletes `nextOverrides[key]` and returns the updated state (restoring the habit in its original `state.habits` position).
- In `src/storage/localStorage.ts`, extend `sanitizeOverride` to preserve boolean `isUserSkip` and `useShield` fields.

### 2. Streak & Shield evaluation (`src/domain/streaks.ts`)
- Inside `evaluateStreaksAndShields(state, today)`, for each habit on each date `earliest <= date <= today`:
  - Check `const override = state.overrides[entryKey(habit.id, date)]` **before** the `isHabitScheduledOnDate` skip check:
  - If `override?.kind === 'skip' && override.isUserSkip`:
    - If `override.useShield`:
      - If `shieldCount > 0 && streaks[habit.id] >= 1`: deduct `shieldCount -= 1`, record `protectedDays[entryKey(habit.id, date)] = true`, and retain `streaks[habit.id]` unchanged (frozen).
      - Else (e.g., if shields were already exhausted earlier in history): reset `streaks[habit.id] = 0`.
    - Else (`useShield` not set / false):
      - Reset `streaks[habit.id] = 0` without consuming a Shield (explicitly skipped without protection).
    - Continue to next habit.
- **Why this works cleanly for both skipping and restoring:**
  - When a user skips **with Shield** on `today` (or a past day), `reconcileShields` immediately deducts 1 Shield and marks `protectedDays[key] = true`.
  - When a user skips **without Shield**, `reconcileShields` resets the streak to 0 and does NOT auto-deduct a Shield.
  - When the user clicks **Restore** (`unskipOccurrence`), deleting the override causes `reconcileShields` to replay without the skip, automatically returning the Shield to the central pool and restoring the streak!

### 3. UI & Component wiring (`HabitRow`, `DayBoard`, `App`)
- **`HabitRow.tsx`:**
  - Accept optional `shieldCount?: number` and `onSkip?: (useShield: boolean) => Result`.
  - Determine `const everyday = isEverydayHabit(habit);`.
  - In `.actions`:
    - `reason === 'bonus'` → `Remove bonus`
    - `everyday && onSkip` → `Skip` button toggling an inline confirmation popover (`aria-label="Skip <Habit Name>"`)
    - `!everyday` → existing `Move day` button & popover
  - Inside the `Skip` confirmation popover:
    - `const canUseShield = shieldCount > 0 && streak > 0 && date <= today;`
    - When `canUseShield`: show confirmation message mentioning available Shields and streak, with **`Skip & use Shield`** (primary), **`Skip without Shield`** (secondary), and **`Cancel`**.
    - When `!canUseShield`: show confirmation message (noting streak reset if `streak > 0 && date <= today`, or simple skip confirmation otherwise) with **`Skip without Shield`** (or **`Skip`**) and **`Cancel`**.
- **`DayBoard.tsx`:**
  - Accept `onSkip?: (habitId: string, date: DateKey, useShield: boolean) => Result` and `onUnskip?: (habitId: string, date: DateKey) => void`.
  - Partition habits for `date` into `scheduled`, `skipped` (`override?.kind === 'skip' && override.isUserSkip`), `offSchedule` (active, not scheduled, and not user-skipped), and `inactive`.
  - Render a collapsible `<Drawer title="Skipped" count={skipped.length} listLabel="Skipped habits">` at the bottom of `DayBoard` (only when `skipped.length > 0`).
  - Each item in `Skipped` displays the habit name, an optional `🛡 Shielded` badge if `protectedDays[key]` (or `override.useShield`) is true, and a **`Restore`** button (`aria-label="Restore <Habit Name>"`) calling `onUnskip(habit.id, date)`.
- **`App.tsx` & `useHabitTracker.ts`:**
  - Wire `skipOccurrence` and `unskipOccurrence` through `useHabitTracker` and pass them to `DayBoard`.

## Risks / Trade-offs

- **Existing tests:** Check whether any existing test calls `Move day` on a daily habit (`weekdays: [0..6]`). Earlier tests (`DayBoard.test.tsx`, `App.test.tsx`) move `Run` (`[1, 3, 5]`) and `Read` (`[1, 4, 6]`), both of which are set-day habits, so existing move tests remain valid.
- **Skipping on a future day (`date > today`):** Since streaks aren't evaluated on future days yet, future-day skips show a simple `Skip` confirmation (no Shield spent) and remove the habit into `Skipped` for that planned day.
