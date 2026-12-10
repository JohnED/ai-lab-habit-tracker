# Proposal: Skip Everyday Habits with Optional Shield Protection

## Why

"Move day" moves an occurrence from a scheduled weekday to an unscheduled weekday, which is impossible for habits scheduled every day (all 7 weekdays). Replacing "Move day" with a dedicated **Skip** action for everyday habits gives users a clean way to take a day off, choose whether to spend a central Shield to protect their streak, view skipped habits in a collapsible **Skipped** drawer, and restore any skipped habit back to its original board position (refunding the Shield if one was used).

## What Changes

- **Restrict "Move day" to set-day habits:** Show `Move day` only for habits scheduled on a subset of weekdays (`habit.weekdays.length < 7`). Everyday habits (`habit.weekdays.length === 7`) show `Skip` instead.
- **Skip everyday habits with confirmation & Shield choice:** Clicking `Skip` opens a confirmation prompt allowing the user to skip the habit for the selected date, choosing either to **use a Shield** (when at least 1 Shield is available and the habit has an active streak) to retain the streak, or to **skip without a Shield** (resetting the streak on that day without spending a Shield).
- **Collapsible "Skipped" drawer at the bottom of the board:** Skipped habits are removed from the main board for that day and listed in a collapsible **Skipped** section at the bottom of `DayBoard` (separate from `Off-schedule habits`), showing a `Shielded` badge when a Shield was used.
- **Restore skipped habits & refund Shield:** Each habit in the **Skipped** drawer can be restored to the main board in its **exact original position**. If a Shield was used for that skip, restoring the habit automatically returns the Shield to the central pool.
- **Preserve original position on subsequent days:** Skipping a habit applies only to the selected date (`overrides`), so on all other days the habit continues to appear in its original board position.

## Capabilities

### New Capabilities
- None (extends `habit-tracking`).

### Modified Capabilities
- `habit-tracking`:
  - Restrict `Move day` to habits with specific weekdays (`weekdays.length < 7`).
  - Add `Skip an everyday habit with optional Shield protection`, covering the Skip confirmation with Shield/no-Shield choice, the collapsible `Skipped` drawer, restoring to original position with Shield refund, and preserving original position on subsequent days.

## Impact

- **Domain (`src/domain/types.ts`, `src/domain/schedule.ts`, `src/domain/streaks.ts`):**
  - Add `isEverydayHabit(habit)` helper.
  - Extend `DateOverride` with optional `isUserSkip?: boolean` and `useShield?: boolean` flags on `kind: 'skip'`.
  - Add `skipOccurrence(state, habitId, date, useShield)` and `unskipOccurrence(state, habitId, date)` domain actions.
  - Update `evaluateStreaksAndShields` so user-skipped days with `useShield: true` deduct 1 Shield and freeze the streak (even on `today`), while user-skipped days with `useShield: false` reset the streak without auto-deducting a Shield.
- **Storage & Hook (`src/storage/localStorage.ts`, `src/hooks/useHabitTracker.ts`):**
  - Sanitize `isUserSkip` and `useShield` in `sanitizeOverride` (backward-compatible with existing v1 payloads).
  - Expose `skipOccurrence` and `unskipOccurrence` actions from `useHabitTracker`.
- **UI (`src/components/HabitRow.tsx`, `src/components/DayBoard.tsx`, `src/App.tsx`):**
  - Replace `Move day` with `Skip` + inline confirmation popover (with Shield/no-Shield buttons) on everyday habits.
  - Render a collapsible `Skipped` drawer at the bottom of `DayBoard` with per-item `Restore` button and `Shielded` badge.
- **Tests:** Add unit, storage, component, and end-to-end tests across `habits.test.ts`, `localStorage.test.ts`, `DayBoard.test.tsx`, and `App.test.tsx`.
