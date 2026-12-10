# Design

## Context

See `proposal.md` for motivation and `specs/mood-habit/spec.md`, `specs/habit-tracking/spec.md`, and `specs/habit-lifecycle/spec.md` for behavioral requirements.

### Spec-to-Code Cross-Check

Cross-checked `openspec/specs/` against `src/` before designing:
- `src/domain/schedule.ts` matches `habit-tracking`: `addHabit`, `updateHabit`, `deleteHabit`, `toggleHabitSlot`, `rescheduleOccurrence`, and `skipOccurrence` operate uniformly on all `Habit` records.
- `src/domain/lifecycle.ts` matches `habit-lifecycle`: `pauseHabit` and `endHabit` accept any existing `Habit`.
- `src/domain/streaks.ts` matches `habit-tracking` (`Habit Shields`): `evaluateStreaksAndShields` earns milestones for every habit and pushes all incomplete past-day active-streak habits into `missed` for automatic Shield deduction.
- `src/storage/localStorage.ts` matches `habit-tracking` (`Single-browser persistence`): `sanitizeHabit` strips unknown fields, so `systemKind` must be explicitly preserved during sanitization.
- `src/components/HabitRow.tsx`, `src/components/HabitFormModal.tsx`, and `src/components/DayBoard.tsx` match `habit-tracking` and `habit-lifecycle` with no spec-to-code drift.
- Existing `src/App.test.tsx` tests currently assume zero habits exist on initial render (e.g., `"no habits yet"` after deleting a created habit, and ungrouped/category ordering tests). Those integration tests will be updated to reflect the auto-added Mood Habit.

## Goals / Non-Goals

**Goals:**
- Automatically maintain one built-in, always-active everyday Mood Habit (`Log Mood`, default target `1`) without breaking existing `createEmptyTrackerState()` / `loadTrackerState()` domain and storage unit tests.
- Keep Mood Habit completions strictly synchronized with `MoodState` entries per local `YYYY-MM-DD` date, capped at each day's target, with immediate recalculation on mood logging, mood deletion, or target changes.
- Enforce read-only slots, restricted editing (daily minimum target, category, optional note only), blocked lifecycle/skip/delete actions, and earn-only Shield participation in both domain logic and UI.

**Non-Goals:**
- Changing `MoodEntry` / `MoodState` persistence format (`habit-tracker:mood:v1`) or adding mood-to-habit backfilling across days.
- Allowing users to create additional system habits or toggle Mood Habit slots manually.
- Allowing the Mood Habit to consume central Shields on missed past days.

## Decisions

### 1. Stable Built-In Identity (`MOOD_HABIT_ID` and `systemKind?: 'mood'`)
- **Decision:** Add `systemKind?: 'mood'` to `Habit` in `src/domain/types.ts`, define `MOOD_HABIT_ID = '__mood_habit__'`, `MOOD_HABIT_NAME = 'Log Mood'`, `MOOD_HABIT_DEFAULT_TARGET = 1`, and `MOOD_HABIT_DEFAULT_CATEGORY = 'Mental Well-being'`, and expose `isMoodHabit(habit)` in `src/domain/moodHabit.ts`. Preserve `systemKind === 'mood'` in `sanitizeHabit` in `src/storage/localStorage.ts`.
- **Rationale:** Using an explicit `systemKind` flag + reserved ID makes detection deterministic even if future built-in habits are introduced, avoids brittle name matching, and keeps existing user habits untouched (`systemKind` omitted).
- **Alternative considered:** Detecting the Mood Habit by `name === 'Log Mood'`. Rejected because users might have created or might create a regular habit with a similar name.

### 2. App/Hook Auto-Seeding Instead of Mutating `createEmptyTrackerState()`
- **Decision:** Keep `createEmptyTrackerState()` returning an empty `habits: []` so existing pure domain and storage unit tests stay valid, and run `ensureMoodHabit(state, today, moodState)` inside `useHabitTracker` on mount and whenever `today` or `moodState` changes.
  - When no `isMoodHabit` habit exists in `state.habits`, prepend/append the built-in `Log Mood` habit (`targetPerDay: 1`, `weekdays: ALL_WEEKDAYS`, `category: 'Mental Well-being'`, `createdAt` set to the earliest existing mood entry's `date` if earlier than `today`, otherwise `today`).
  - If an existing Mood Habit record was somehow saved with `inactivePeriods`, strip `inactivePeriods` and `skip` overrides during `ensureMoodHabit` so it remains always active.
- **Rationale:** Avoids breaking existing `src/domain/habits.test.ts` and `src/storage/localStorage.test.ts` fixtures that expect `createEmptyTrackerState()` to have 0 habits, while guaranteeing every live `App` / `useHabitTracker` session always has the Mood Habit active.

### 3. Single-Source-of-Truth Completion Sync from `MoodState`
- **Decision:** Implement pure `syncMoodHabitCompletions(trackerState, moodState): TrackerState` in `src/domain/moodHabit.ts` and invoke it via `useHabitTracker` (passing `mood.state` from `App.tsx` into `useHabitTracker(undefined, today, mood.state)`):
  - Group `moodState.entries` by local `entry.date` (`YYYY-MM-DD`).
  - Gather all dates present in `moodState.entries` plus any dates that currently have `completions[entryKey(moodHabit.id, date)]`.
  - For each such `date`:
    - `target = getHabitTargetOnDate(moodHabit, date)`
    - `count = Math.min(moodCountForDate, target)` (caps additional moods above minimum; never carries across dates).
    - If `count === 0`, remove `completions[entryKey(moodHabit.id, date)]`; otherwise set it to `[...Array(count).fill(true), ...Array(target - count).fill(false)]`.
  - Run `reconcileShields` after completion sync so streaks and earned Shields stay immediately consistent when moods are added or deleted.
- **Rationale:** Deriving completions deterministically from `moodState` guarantees that adding a mood, deleting a mood, or changing today's minimum target can never leave stale completion slots or double-counted moods.
- **Alternative considered:** Mutating `tracker.completions` imperatively on `logMood` / `deleteMoodEntry` events. Rejected because event-driven mutations can drift out of sync across page reloads, target changes, or corrupted storage recovery.

### 4. Domain Guards + UI Restrictions
- **Decision:** Enforce built-in Mood Habit invariants in both domain functions and UI components:
  - **Domain (`schedule.ts`, `lifecycle.ts`):**
    - `toggleHabitSlot`: no-op if `isMoodHabit(habit)`.
    - `deleteHabit`: no-op if `isMoodHabit(habit)`.
    - `updateHabit`: when `isMoodHabit(habit)`, preserve `name: MOOD_HABIT_NAME`, `weekdays: [...ALL_WEEKDAYS]`, `systemKind: 'mood'`, while updating `targetPerDay` (and `targetHistory` via `upsertTargetHistory`), `category`, and `note`.
    - `skipOccurrence`, `rescheduleOccurrence`, `pauseHabit`, `endHabit`: return `err(...)` / no-op if `isMoodHabit(habit)`.
  - **UI (`HabitRow.tsx`, `HabitFormModal.tsx`):**
    - `HabitRow`: when `isMoodHabit(habit)`, render slots with `disabled` (`aria-readonly="true"`), show an `Auto-tracked` subtle badge, and omit `Skip` and `Move day` buttons while keeping `Edit` and card reordering available.
    - `HabitFormModal`: when `isMoodHabit(habit)`, show `Name` as read-only (`disabled`), label target as `Minimum moods per day`, allow editing `Minimum moods per day`, `Category`, and `Note`, and hide `Schedule` (weekdays), `LifecycleControls` (`Pause`/`End`), and `Delete`.

### 5. Earn-Only Shields in `evaluateStreaksAndShields`
- **Decision:** In `src/domain/streaks.ts`, inside `evaluateStreaksAndShields`:
  - When `completed >= target` for the Mood Habit, increment `streaks[habit.id]` and award `pendingMilestones` / central Shields identically to other habits.
  - When `date < today && completed < target` for the Mood Habit, reset `streaks[habit.id] = 0` directly instead of adding it to `missed`, so it never consumes a central Shield.
- **Rationale:** Keeps all streak and Shield accounting deterministic in one chronological pass with zero special-case storage flags.

## Risks / Trade-offs

- **Existing `App.test.tsx` tests assuming an empty initial habit list** → Update affected test queries in `src/App.test.tsx` (e.g., excluding or accounting for `Log Mood` in board/category assertions and updating the delete-last-habit test so `Log Mood` remains when custom habits are deleted).
- **Increasing today's minimum target after logging surplus moods** → Because `MoodState` retains every logged mood entry for the day, raising today's target from `1` to `3` when `2` moods were already logged today automatically syncs to `2 / 3` without losing or fabricating moods. This matches the single-source-of-truth design cleanly.
- **Reordering & grouping** → Keeping `Log Mood` in `state.habits` lets users reorder it and group it by category (`Mental Well-being` by default) like any other habit card.
