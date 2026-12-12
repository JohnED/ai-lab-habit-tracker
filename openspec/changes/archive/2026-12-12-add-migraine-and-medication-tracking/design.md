# Design

## Context

See `proposal.md` for motivation and `specs/migraine-tracking/spec.md` and `specs/migraine-habit/spec.md` for behavioral requirements.

The application already has a clean vertical slice for mood tracking (`src/domain/mood.ts`, `src/domain/moodHabit.ts`, `src/storage/moodStorage.ts`, `src/hooks/useMoodTracker.ts`, `src/components/MoodSection.tsx`, and the 30-day strip inside `src/components/VisualSummary.tsx`) and a generalized system-habit hook inside `useHabitTracker`. `App.tsx` tracks local date rollovers every 60 seconds via `useToday()`.

### Spec-to-Code Cross-Check

Cross-checked all 11 specs in `openspec/specs/` against `src/` before designing:
- `src/components/VisualSummary.tsx` matches `habit-tracking` and `mood-tracking` (progress ring, 12-week heatmap, and 30-day clickable mood bar strip).
- `src/domain/moodHabit.ts`, `src/domain/schedule.ts`, `src/domain/lifecycle.ts`, `src/domain/streaks.ts`, `src/components/HabitRow.tsx`, and `src/components/HabitFormModal.tsx` match `mood-habit`, `habit-tracking`, `habit-lifecycle`, and `form-accessibility`.
- `src/storage/localStorage.ts` matches `habit-tracking` and `mood-habit`.
- **No spec-to-code drift detected.**

## Goals / Non-Goals

**Goals:**
- Keep migraine/head check-ins and Sumatriptan tablet logging cleanly separated in both domain models and UI (`MigraineSection` and `SumatriptanSection`), while sharing the cohesive `habit-tracker:migraine:v1` client-side persistence module.
- Support past-day and unrestricted editing (`date <= today`) on migraines with `Start Time` -> `End Time` -> `End Date` ordering, an additional optional `endNote` whenever an episode is recorded as ended (preserving the initial onset `note`), `Ongoing` episode tracking, and next-day automatic resolution prompts driven by `useToday()`.
- Provide fast standalone Sumatriptan recording (`50mg` / `100mg`) with strictly `Today` (default) and `Yesterday` toggles (no editable date picker, stored as the resolved local `YYYY-MM-DD` date) and editable `Time` (`HH:MM`, defaulted to the current local time).
- Generalize the existing built-in system habit mechanism (`SystemHabitKind = 'mood' | 'migraine'`) so `Log Mood` and `Log Migraine` share identical read-only, non-deletable, non-pausable, non-skippable, earn-only Shield behavior.
- Render both 30-day trend strips inside `VisualSummary` using theme tokens from `src/styles/tokens.css`, including `--danger` highlighting for days exceeding `200mg` Sumatriptan.

**Non-Goals:**
- Changing `mood-tracking` rules (mood remains Today-only with a 15-minute edit lock).
- Supporting medications beyond Sumatriptan (`50mg` / `100mg`), an editable date picker on Sumatriptan logging, or external push notifications outside the open web app.
- Rendering a day-of-week by hour-of-day migraine heatmap.

## Decisions

### 1. Dedicated `localStorage` key (`habit-tracker:migraine:v1`) Holding Both Collections
- **Decision:** Store migraine check-ins (`entries`) and standalone Sumatriptan dose records (`medications`) together under `MIGRAINE_STORAGE_KEY = 'habit-tracker:migraine:v1'` via `src/storage/migraineStorage.ts` and `src/storage/preferences.ts`:
  ```ts
  export interface MigraineState {
    version: 1;
    entries: MigraineEntry[];
    medications: SumatriptanEntry[];
  }
  ```
  Sanitization handles missing `medications` arrays gracefully (defaulting to `[]`) so any previously saved v1 payload without `medications` loads cleanly without data loss.
- **Rationale:** Keeps all migraine and Sumatriptan data isolated from `TrackerState` (`habit-tracker:v1`) and `MoodState` (`habit-tracker:mood:v1`) while keeping both collections synchronized in one atomic `useMigraineTracker` state object for `VisualSummary` and reload persistence.
- **Alternative considered:** Creating a fourth `localStorage` key exclusively for Sumatriptan. Rejected because both features share the same clinical domain and `VisualSummary` trend area, and keeping `entries` and `medications` as separate arrays inside `MigraineState` already decouples their lifecycles completely.

### 2. Decoupled Pure Domain Models (`src/domain/migraine.ts`)
- **Decision:** Separate `MigraineEntry` and `SumatriptanEntry` cleanly, returning `MigraineStateResult<T>` (`{ state, result: Result<T> }`) from all fallible operations:
  ```ts
  export type MigraineStatus = 'no' | 'cusp' | 'yes';
  export type PainScore = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
  export type SumatriptanDoseMg = 50 | 100;
  export type SumatriptanDayChoice = 'today' | 'yesterday';

  export interface MigraineEntry {
    id: string;
    date: DateKey;           // Local YYYY-MM-DD (<= today)
    createdAt: string;       // ISO-8601 audit timestamp
    updatedAt: string;       // ISO-8601 audit timestamp
    status: MigraineStatus;
    painScore?: PainScore;   // Present iff status === 'yes'
    startTime?: string;      // Local HH:MM (required on 'cusp' | 'yes', omitted on 'no')
    endDate?: DateKey;       // Local YYYY-MM-DD (present iff resolved; omitted when ongoing)
    endTime?: string;        // Local HH:MM (present iff resolved; omitted when ongoing)
    note?: string;           // Onset note: required non-empty on 'cusp'; optional on 'no' | 'yes'
    endNote?: string;        // Additional optional closing note: allowed iff resolved on 'cusp' | 'yes'
  }

  export interface SumatriptanEntry {
    id: string;
    date: DateKey;           // Resolved local YYYY-MM-DD (today or addDays(today, -1) on creation)
    time: string;            // Local HH:MM (defaults to current time, editable)
    doseMg: SumatriptanDoseMg;
    createdAt: string;       // ISO-8601 audit timestamp
    updatedAt: string;       // ISO-8601 audit timestamp
  }
  ```
  - **Migraine validation (`validateMigraineEntryInput`):**
    - Reject `date > today` or invalid `DateKey`.
    - On `'no'`: omit `painScore`, `startTime`, `endDate`, `endTime`, and `endNote`; keep optional trimmed `note`.
    - On `'cusp'`: require non-empty trimmed `note`, omit `painScore`, require valid `HH:MM` `startTime`.
    - On `'yes'`: require integer `painScore` in `1..10`, allow optional trimmed `note`, require valid `HH:MM` `startTime`.
    - On `'cusp' | 'yes'` when `endTime` is supplied: default `endDate` to `date`, require `endDate >= date && endDate <= today` and `${endDate}T${endTime} >= ${date}T${startTime}`, and keep optional trimmed `endNote`; when `endTime` is blank, omit `endDate`, `endTime`, and `endNote` (`Ongoing`).
  - **Ongoing resolution (`resolveOngoingMigraine`):** Accepts `(state, entryId, endDate, endTime, today, endNote?, now)` and preserves the entry's existing `note` untouched while saving `endDate`, `endTime`, and optional trimmed `endNote`.
  - **Sumatriptan operations:**
    - `resolveSumatriptanDate(dayChoice: SumatriptanDayChoice, today: DateKey): DateKey` returns `today` for `'today'` and `addDays(today, -1)` for `'yesterday'`.
    - `logSumatriptanDose(state, { dayChoice, time, doseMg }, today, now)` validates `dayChoice`, valid `HH:MM` `time`, and `doseMg` (`50 | 100`), storing the resolved local `DateKey` (`date`).
    - `updateSumatriptanDose(state, doseId, { doseMg, time }, now)` and `deleteSumatriptanDose(state, doseId)` allow unrestricted editing/deletion without affecting `state.entries`.
- **Rationale:** Decoupling `SumatriptanEntry` from `MigraineEntry` accurately models real-world dosing (taking a tablet hours after onset, taking multiple doses during one attack, or recording yesterday's dose in two clicks) while storing `endNote` separately guarantees closing reflections never overwrite required `Cusp` onset notes.
- **Alternative considered:** Embedding a `doses: SumatriptanEntry[]` array inside each `MigraineEntry`. Rejected because users can take Sumatriptan before logging a migraine or independently of editing a prior episode, and the user explicitly requested separating the recording flows.

### 3. UI Layout & Field Ordering (`MigraineSection` and `SumatriptanSection`)
- **Decision:** Render two distinct cards in `App.tsx` below `MoodSection` (`MigraineSection` and `SumatriptanSection`):
  - **`MigraineSection`:**
    - Removes all Sumatriptan UI controls and badges.
    - Orders timeframe inputs strictly **`Start Time` -> `End Time` -> `End Date`** across the check-in form, inline entry editor, and next-day automatic ongoing follow-up prompt (`End Time` -> `End Date` -> optional `End note`).
    - Shows the additional optional **`End note`** input whenever an episode is being recorded as ended: in the check-in form and inline editor once `End Time` is non-empty, and inside the next-day ongoing follow-up prompt. Displays both onset `note` and closing `endNote` clearly on each entry card.
    - Next-day auto-prompt tracks session/day dismissals keyed by `${entry.id}:${today}` so clicking `Still ongoing` snoozes for `today` and re-triggers automatically when `useToday()` advances.
  - **`SumatriptanSection`:**
    - Dose toggle buttons: **`50mg`** and **`100mg`**.
    - Day toggle buttons: strictly **`Today`** (defaulted on load and after submission) and **`Yesterday`**, with **no `<input type="date">` date picker**.
    - Editable **`Time`** input (`<input type="time">`) initialized to current local wall-clock time (`formatLocalTime()`) and refreshed after submission.
    - Lists Sumatriptan doses recorded for the currently viewed `DateNav` date (`getSumatriptanEntriesForDate(migraineState, date)`) with time, dose badge, inline edit (`doseMg` + `time`), and delete controls.
- **Rationale:** Putting `End Time` before `End Date` matches same-day entry ergonomics, while strictly `Today` / `Yesterday` toggles on `SumatriptanSection` keep medication logging ultra-fast with minimal cognitive load.
- **Alternative considered:** Merging both recorders as tabs inside one card. Rejected so both controls remain immediately visible and independent with zero extra tab-switching clicks.

### 4. Two 30-Day Trend Strips in `VisualSummary`
- **Decision:** Keep both interactive 30-day strips inside `VisualSummary.tsx`:
  - `getDailyMigraineSummary(state, date, today)` / `getMigraineTrendDays(state, today, 30)` aggregate `state.entries` (peak severity across entries and overlapping multi-day episodes, distinct calm green `'clear'` marker for logged `No` days).
  - `getDailyMedicationSummary(state, date)` / `getMedicationTrendDays(state, today, 30)` aggregate `state.medications` strictly by `med.date === date`, flagging `totalMg > 200` as `'over-limit'` (`var(--danger)` reddish hue).
- **Rationale:** Purely derived from the decoupled arrays so each strip stays exact and independent.

### 5. Generalized System Habit Infrastructure (`SystemHabitKind = 'mood' | 'migraine'`)
- **Decision:** Keep `SystemHabitKind = 'mood' | 'migraine'`, `Log Migraine` (`Health`, default `1`/day), `ensureMigraineHabit`, and `syncMigraineHabitCompletions` strictly driven by `migraineState.entries` (migraine check-ins only — logging Sumatriptan does not alter `Log Migraine` slots).
- **Rationale:** Preserves the exact contract between the migraine check-in tracker and the `Log Migraine` daily habit card.

## Risks / Trade-offs

- **Default `Time` staleness if tab stays open idle** → On `SumatriptanSection`, keeping `draftTime` empty/default-derived until the user edits it (or refreshing `formatLocalTime()` when selecting a dose/submitting) ensures the default time reflects when the record is actually being recorded rather than when the page first loaded hours earlier.
- **Historical payloads created before separation** → `parseMigraineState` defaults missing `medications` to `[]` and ignores legacy `sumatriptanMg` fields on `MigraineEntry`, preventing crashes on existing local storage data.
- **Vertical page density** → Rendering `SumatriptanSection` as a compact single-row card (dose toggles + `Today`/`Yesterday` toggles + `Time` + submit) minimizes added page height.
