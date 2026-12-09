# Proposal

## Why

Currently, changing a habit's daily target (`targetPerDay`) retroactively rewrites and clamps all historical `completions` arrays to the new target and recalculates past heatmap percentages against the new target. If a user completed a habit 3 times on a past day and later lowers the target to 2 or 1 (or raises it from 2 to 4), their historical records and past completion ratios are altered or truncated. Recording effective-dated target changes lets users freely increase or decrease times per day going forward while keeping historic completion records and past progress completely intact.

## What Changes

- Stop mutating or clamping existing `state.completions` records in `updateHabit` when `targetPerDay` changes.
- Add optional effective-dated target history (`targetHistory?: TargetChange[]`) on `Habit` so `getHabitTargetOnDate(habit, date)` resolves the daily target that was in effect on each calendar date, applying target edits from `effectiveDate` (defaulting to `today`) forward.
- Update slot lookup (`getHabitSlots`), slot toggling (`toggleHabitSlot`), and daily/heatmap summaries (`getDaySummary`, `getHeatmapDays`, `countCompletedSlots`) to use `getHabitTargetOnDate(habit, date)` and never truncate or discard recorded completions exceeding a lowered target.
- Persist and sanitize optional `targetHistory` in `localStorage` (`habit-tracker:v1`) with full backward compatibility for existing saved habits.

## Capabilities

### New Capabilities
<!-- None: extends the existing `habit-tracking` capability. -->

### Modified Capabilities
- `habit-tracking`: Update `Habit editing and deletion` so editing a habit's daily target applies from the current/upcoming date without mutating historic records, and add `Adjust Daily Target Without Altering Historic Records`.

## Impact

- **Domain (`src/domain/types.ts`, `src/domain/schedule.ts`, `src/domain/summary.ts`)**: Add `TargetChange`, optional `targetHistory?: TargetChange[]` on `Habit`, `getHabitTargetOnDate(habit, date)`, update `updateHabit` to record an effective-dated target entry without rewriting `state.completions`, and update `getHabitSlots` / `toggleHabitSlot` / `countCompletedSlots` / `getDaySummary` to preserve historic counts and targets.
- **Storage & Hook (`src/storage/localStorage.ts`, `src/hooks/useHabitTracker.ts`)**: Sanitize optional `targetHistory` in `sanitizeHabit` (backward-compatible with existing `habit-tracker:v1` payloads) and pass `effectiveDate` (`today`) into `updateHabit`.
- **UI (`src/App.tsx`, `src/components/HabitRow.tsx`)**: Pass `today` when calling `tracker.updateHabit(editingHabit.id, input, today)` and display actual `done / target` on cards without truncating historic completions.
- **Tests**: Update `src/domain/habits.test.ts`, `src/storage/localStorage.test.ts`, and `src/App.test.tsx` to cover increasing and decreasing `targetPerDay` while preserving historic completion counts and past heatmap ratios across reloads.
