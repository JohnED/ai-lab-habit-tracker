# Proposal

## Why

Migraine sufferers need a way to track head/eyestrain status across clear ("good") days as well as cusp and attack episodes—capturing pain intensity, episode duration (including ongoing episodes that cross midnight), onset and closing notes, and independent Sumatriptan intake—right alongside daily habits and mood trends. Keeping migraine check-ins and Sumatriptan tablet logging separate makes it effortless to record doses taken hours after onset or the next morning without double-logging episodes or forcing screen use mid-attack.

## What Changes

- Add a three-state **Migraine Check-In** (`No`, `Cusp`, `Yes`) decoupled from Sumatriptan recording for tracking head/eyestrain on Today and past dates (`date <= today`, blocking future dates) with unrestricted editing and deletion (no 15-minute edit lock):
  - **`No` (clear / good day):** instant check-in with an optional note; no pain scale or timeframe inputs.
  - **`Cusp`:** requires a non-empty onset note, captures episode timeframe ordered **`Start Time` -> optional `End Time` -> optional `End Date`** (blank `End Time` marks the episode `Ongoing`), and allows an **additional optional End Note** whenever the episode is recorded as ended (preserving the onset note).
  - **`Yes` (migraine):** presents a required `1`–`10` pain scale selection, allows an optional onset note, captures episode timeframe ordered **`Start Time` -> optional `End Time` -> optional `End Date`** (blank `End Time` marks the episode `Ongoing`), and allows an **additional optional End Note** whenever the episode is recorded as ended.
- Automatically prompt the user on a subsequent local day (`today > entry.date`, on app load or midnight rollover) whenever an earlier `Cusp` or `Yes` entry is still `Ongoing`, presenting **`End Time` -> `End Date`** and an **optional End Note** to close the episode without overwriting its onset note, or dismissing as `Still ongoing` while keeping the episode active.
- Add a separate standalone **Sumatriptan Recorder** decoupled from Migraine check-ins:
  - Presents dose choices **`50mg`** and **`100mg`**.
  - Presents day toggle buttons strictly limited to **`Today` (default)** and **`Yesterday`** with no editable date picker, storing the resolved local `YYYY-MM-DD` date (`today` or `today - 1 day`).
  - Captures **`Time`** (`HH:MM`), defaulted to the time the record is being recorded and editable to any valid time required, with unrestricted editing and deletion of recorded doses.
- Add two interactive 30-day trend strips in `VisualSummary` matching the `Last 30 days mood` design:
  - **Last 30 days migraines & intensity:** summarizes each day from migraine check-ins by peak severity (`Yes` max `1`–`10` > `Cusp` > logged `No` > unlogged), uses a distinct calm green marker for logged `No` days separate from unlogged days, and reflects overnight/multi-day episodes across each overlapped local calendar date (`[date, endDate ?? today]`).
  - **Last 30 days Sumatriptan (Tablets taken):** aggregates daily total `mg` and dose count from standalone Sumatriptan records for each date, colouring any day exceeding **`200mg` (`> 200mg`)** in a reddish warning hue (`--danger`).
- Automatically seed an always-active everyday built-in **`Log Migraine`** habit card (default daily minimum `1`, default category `Health`) following the same rules as `Log Mood`:
  - Editable daily minimum target (`>= 1`, preserving historical completion counts and prior targets untouched), category, and optional habit note; prohibited from deleting, pausing, ending, skipping, moving day, renaming, or changing weekdays.
  - Read-only slots auto-completed once per migraine check-in recorded for that local date (capped at that day's target, zero cross-day carry-over, immediate recalculation on entry addition or deletion).
  - Earn-only Shield participation: contributes qualifying streak milestones toward central Shields and resets to `0` on incomplete past days without consuming central Shields.
- **Explicit non-goals (out of scope):** no backend server or authentication, no OS-level push notifications outside the web app, no multi-medication catalog beyond Sumatriptan (`50mg` / `100mg`), and no day-of-week by hour-of-day heatmap UI.

## Capabilities

### New Capabilities
- `migraine-tracking`: Three-state (`No`, `Cusp`, `Yes`) head/eyestrain and migraine check-ins with conditional required note/pain scale (`1`–`10`), `Start Time` -> `End Time` -> `End Date` episode timeframes with `Ongoing` state, additional optional End Notes on episode resolution, next-day automatic ongoing follow-up prompt, separate standalone Sumatriptan (`50mg` / `100mg`) recording with strictly `Today`/`Yesterday` toggles (stored as local dates, no date picker) and editable `Time` defaulted to now, two 30-day trend strips (including `> 200mg` reddish warning highlight), and client-side `localStorage` persistence.
- `migraine-habit`: Automatically added always-active everyday `Log Migraine` built-in habit (`Health`, default `1`/day) with read-only migraine-tracker-driven slot completion, capped daily counting without cross-day carry-over, immediate sync on entry edits/deletions, and earn-only Shield streak participation.

### Modified Capabilities
- None.

## Spec Conflicts & Superseded Behavior

Checked all 11 active specs in `openspec/specs/` (`form-accessibility`, `habit-board-layout`, `habit-card-category-and-grouping`, `habit-card-reordering`, `habit-categories`, `habit-lifecycle`, `habit-notes`, `habit-tracking`, `mood-habit`, `mood-tracking`, `theme-mode`) and `openspec/changes/archive/`:
- **No conflicting or superseded requirements.**
- `habit-tracking` and `habit-lifecycle` already phrase their built-in system habit restrictions generally (`built-in system habits (such as the Mood Habit)` / `always-active built-in habits such as the Mood Habit`), so adding `Log Migraine` as a second built-in system habit fits the existing baseline without modifying or retiring any existing requirement.
- `mood-tracking` retains its Today-only real-time check-ins and 15-minute score edit lock exclusively for mood entries; `migraine-tracking` intentionally permits past-day (`date <= today`) migraine logging, `Today`/`Yesterday` Sumatriptan recording, and unrestricted editing so users can log or update attacks after avoiding screens.
- `form-accessibility` and `theme-mode` apply cleanly to all new check-in, medication recording, inline edit, ongoing follow-up, and trend controls.

## Impact

- **Domain (`src/domain/`):** Pure `migraine.ts` (decoupled `MigraineEntry` with optional `endNote` and standalone `SumatriptanEntry` records, validation, CRUD, ongoing resolution, 30-day intensity and Sumatriptan daily summaries) and `migraineHabit.ts` (auto-seeding and slot synchronization), re-exported through `habits.ts`; generalized `SystemHabitKind` (`'mood' | 'migraine'`) and built-in habit guards (`isSystemHabit`) across `types.ts`, `schedule.ts`, `lifecycle.ts`, and `streaks.ts`.
- **Storage & Hooks (`src/storage/`, `src/hooks/`):** Dedicated `migraineStorage.ts` (`habit-tracker:migraine:v1`) sanitizing both `entries` and `medications` via `preferences.ts`; preserve `systemKind: 'migraine'` in `localStorage.ts`; `useMigraineTracker` exposing both migraine and Sumatriptan actions and wiring `migraineState` into `useHabitTracker`.
- **UI (`src/components/`, `src/App.tsx`):** `MigraineSection` (timeframe inputs ordered `Start Time` -> `End Time` -> `End Date`, optional `End note` when ended, unrestricted edit/delete, next-day ongoing follow-up prompt), standalone `SumatriptanSection` (`50mg`/`100mg`, strictly `Today`/`Yesterday` buttons with no date picker, editable `Time` defaulted to now, daily dose list), `VisualSummary` two 30-day trend strips (using `--danger` above `200mg`), and generalized system-habit UI handling in `DayBoard`, `HabitRow`, and `HabitFormModal`.
- **Tests (`src/`):** Unit, storage, hook, component, and end-to-end integration tests covering decoupled migraine and Sumatriptan recording, `Today`/`Yesterday` resolution, `Start Time` -> `End Time` -> `End Date` ordering, separate onset and end notes, `> 200mg` highlighting, ongoing prompts, and `Log Migraine` habit sync and Shield rules.
