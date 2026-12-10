# Proposal

## Why

The app now has a real-time Mood Tracker alongside daily habits, but recording a mood does not automatically count toward a daily habit or build a streak. Automatically adding a built-in Mood Habit turns daily mood check-ins into a streak-tracked habit with zero double-entry.

## What Changes

- Automatically add a built-in, always-active everyday Mood Habit (`Log Mood`, default minimum `1` check-in per day, default category `Mental Well-being`) on load for both new and existing users.
- Allow editing only the Mood Habit's minimum daily mood target (`>= 1`, preserving historic completion counts and prior targets), category, and optional note; keep its name (`Log Mood`), everyday schedule (`7` days/week), and active status fixed (cannot Delete, Pause, End, Skip, or Move day).
- Make the Mood Habit card's check-off slots read-only and automatically synchronized with recorded mood entries for each local date (`YYYY-MM-DD`):
  - Recording a mood marks one slot complete on that date, up to the day's minimum target.
  - Additional moods recorded above the daily minimum are not counted against the habit (progress stays capped at `target / target`).
  - Moods never carry over to the next day or count against the previous day.
  - Deleting a mood entry immediately removes its recognition from that day's Mood Habit card and recalculates progress, heatmap shading, and streaks.
- Track the Mood Habit's consecutive-day streak (incrementing only when all required daily moods—default `1` or the configured minimum—are recorded) and allow it to earn central Shield milestones without ever consuming central Shields on missed past days (resets to `0` on an incomplete past day).

## Capabilities

### New Capabilities
- `mood-habit`: Automatically added always-active everyday Mood Habit with read-only mood-driven slot completion, capped daily counting without cross-day carry-over, immediate removal upon mood deletion, and earn-only Shield streak participation.

### Modified Capabilities
- `habit-tracking`: Exclude always-active built-in Mood Habit from manual slot toggling, habit deletion, everyday skipping, and automatic Shield consumption while still allowing it to earn Shield milestones and have its daily minimum target, category, and note edited.
- `habit-lifecycle`: Exclude always-active built-in Mood Habit from pause and end lifecycle actions.

## Spec Conflicts & Superseded Behavior

Checked all 9 active specs in `openspec/specs/` (`habit-board-layout`, `habit-card-category-and-grouping`, `habit-card-reordering`, `habit-categories`, `habit-lifecycle`, `habit-notes`, `habit-tracking`, `mood-tracking`, `theme-mode`) and `openspec/changes/archive/`:
- **`habit-tracking` updates (via `MODIFIED Requirements`):**
  - `Habit editing and deletion`: Previously allowed editing all habit fields and deleting any habit; updated to restrict built-in system habits (such as the Mood Habit) to permitted editable fields (`targetPerDay`, `category`, `note`) and disallow deletion.
  - `Multi-instance daily check-off slots`: Previously allowed toggling every rendered slot; updated to make auto-tracked built-in Mood Habit slots read-only.
  - `Habit Shields (Earned Freeze & Auto-Deduction)`: Previously applied automatic Shield deduction to any active-streak habit; updated so the built-in Mood Habit earns Shield milestones normally but never consumes Shields on missed days.
  - `Skip an everyday habit with optional Shield protection`: Previously allowed skipping any everyday habit; updated to disallow skipping the always-active built-in Mood Habit.
- **`habit-lifecycle` updates (via `MODIFIED Requirements`):**
  - `Pause a habit with optional resume date` & `End a habit while preserving history`: Previously applied to any active habit; updated to exclude always-active built-in habits such as the Mood Habit.
- **No conflicts** with `mood-tracking`, `habit-notes`, `habit-categories`, `habit-card-reordering`, `habit-card-category-and-grouping`, `habit-board-layout`, or `theme-mode`.

## Impact

- **Domain (`src/domain/`):** Extend `Habit` in `types.ts` with optional `systemKind?: 'mood'`; add pure mood-habit seeding, completion sync, and guard helpers in `src/domain/moodHabit.ts` (re-exported via `habits.ts`); enforce built-in guards in `schedule.ts`, `lifecycle.ts`, and earn-only Shield behavior in `streaks.ts`.
- **Storage & Hooks (`src/storage/`, `src/hooks/`):** Sanitize/preserve `systemKind` in `src/storage/localStorage.ts`; auto-seed and synchronize Mood Habit completions from `MoodState` in `useHabitTracker` / `App.tsx`.
- **UI (`src/components/`):** Render read-only auto-tracked slots and hide `Skip`/`Move day` on the Mood Habit in `HabitRow.tsx`; restrict `HabitFormModal.tsx` when editing the Mood Habit to minimum daily moods, category, and optional note (hiding delete, schedule, and lifecycle controls).
- **Tests (`src/`):** Add unit, component, and integration tests covering auto-seeding, mood-to-habit sync, over-target capping, no carry-over, deletion sync, earn-only Shields, and blocked manual/lifecycle actions; update existing `App.test.tsx` assertions that previously assumed zero habits on initial load.
