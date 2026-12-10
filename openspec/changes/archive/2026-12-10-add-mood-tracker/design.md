# Design

## Context

See `proposal.md` for motivation and `specs/mood-tracking/spec.md` for behavioral requirements.

The habit tracker is a client-side React + TypeScript + Vite SPA with pure domain modules in `src/domain/`, `localStorage` persistence in `src/storage/`, React state hooks in `src/hooks/`, and CSS Modules styled with tokens from `src/styles/tokens.css` and shared primitives from `src/styles/shared.module.css`.

### Spec-to-Code Cross-Check

Cross-checked `openspec/specs/` against `src/` before designing:
- `src/components/VisualSummary.tsx` matches `habit-tracking` (`Visual daily progress and history heatmap`): renders the selected day's progress ring and the filterable 12-week (`84`-day) habit heatmap.
- `src/storage/localStorage.ts` matches `habit-tracking` (`Single-browser persistence`): versioned v1 payload under `STORAGE_KEY` with defensive sanitization.
- `src/App.tsx` matches `habit-tracking` (`Date navigation, backfilling, and bounded future planning`): `MAX_FUTURE_DAYS = 30`, local `YYYY-MM-DD` date keys via `getTodayKey()`, and a 60-second `useToday()` interval for midnight rollover.
- **No spec-to-code drift detected** in the areas touched by this change.

## Goals / Non-Goals

**Goals:**
- Model mood tracking as a pure, testable domain module (`src/domain/mood.ts`) with strict local-time metadata (`date`, `dayOfWeek`, `hourOfDay`) ready for a future heatmap and structured notes ready for a future chronological journal view.
- Enforce real-time-only mood logging and the 15-minute mood score edit lock in both domain logic and UI, while keeping entry deletion and note add/edit/delete unrestricted at all times.
- Isolate mood persistence in `src/storage/moodStorage.ts` with defensive parsing so missing or corrupted `localStorage` never breaks the app or affects habit data.
- Integrate the 30-day daily average mood overview into the existing trends area (`VisualSummary`) using existing design tokens and responsive layout conventions.

**Non-Goals:**
- Rendering a day-of-week by hour-of-day mood heatmap component.
- Building a full multi-page journaling UI or journal search/filtering view.
- Adding a backend server, user authentication, cloud sync, or live external AI API calls.
- Coupling mood records to `TrackerState` (`habit-tracker:v1`) or altering any habit scheduling, streak, Shield, or habit-note behavior.

## Decisions

### 1. Dedicated `localStorage` key (`habit-tracker:mood:v1`)
- **Decision:** Persist mood entries in a dedicated versioned key (`MOOD_STORAGE_KEY = 'habit-tracker:mood:v1'`) via `src/storage/moodStorage.ts`, reusing `readPreference`, `writePreference`, and `getDefaultStorage` from `src/storage/preferences.ts`.
- **Rationale:** Keeps the existing habit `TrackerState` schema completely untouched, prevents corrupted mood payloads from resetting habit history, and allows future mood features (heatmap, journal) to evolve independently.
- **Alternative considered:** Embedding `moodEntries` inside `TrackerState` (`habit-tracker:v1`). Rejected because it mixes unrelated domains in one serialized blob and increases blast radius during sanitization.

### 2. Mood Entry & Journal-Ready Note Data Model
- **Decision:** Define `MoodScore = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10`, a frozen `MOOD_SCALE` catalog (1–10 with `score`, `label`, `description`, `emoji`), and:
  ```ts
  export interface MoodNote {
    text: string;
    createdAt: string; // ISO-8601 timestamp
    updatedAt: string; // ISO-8601 timestamp
  }

  export interface MoodEntry {
    id: string;
    score: MoodScore;
    createdAt: string; // ISO-8601 timestamp captured at submission (`now`)
    date: DateKey;     // Local YYYY-MM-DD (via formatLocalDate)
    dayOfWeek: number; // Local 0 (Sun) - 6 (Sat)
    hourOfDay: number; // Local 0 - 23
    note?: MoodNote;
  }
  ```
- **Rationale:** Storing `date`, `dayOfWeek`, and `hourOfDay` in local time at creation guarantees a future heatmap aggregates by the user's actual local wall-clock hour/weekday (even if they later travel across time zones), while `createdAt` preserves exact chronological ordering. Storing `note` directly on `MoodEntry` keeps the mood reference (`entry.id`, `entry.score`, `entry.createdAt`) automatically in sync if the mood score is edited within 15 minutes, while retaining `note.createdAt` and `note.updatedAt` for a future chronological journal view.
- **Alternative considered:** Storing notes in a separate top-level array keyed by `moodEntryId`. Rejected because it requires cascading deletes and risks stale `moodScore` snapshots when a score is edited within the 15-minute window.

### 3. Domain-Enforced Real-Time Logging and 15-Minute Score Edit Lock
- **Decision:** Put `MOOD_EDIT_WINDOW_MS = 15 * 60 * 1000` and `isMoodScoreEditable(entry, nowMs)` in `src/domain/mood.ts`.
  - `logMoodEntry(state, score, noteText, now)` always derives `createdAt`, `date`, `dayOfWeek`, and `hourOfDay` from `now`—never from the currently selected calendar date.
  - `updateMoodScore(state, entryId, score, now)` validates `isMoodScoreEditable(entry, now.getTime())` and returns a `Result` error if elapsed time is `>= 15` minutes.
  - `deleteMoodEntry`, `saveMoodNote`, and `deleteMoodNote` impose no time-window restriction.
- **Rationale:** Enforcing invariants in pure domain functions ensures tests can deterministically verify boundary conditions (e.g., 14m59s vs 15m00s) without mocking timers in components.
- **UI live lock update:** `useMoodTracker` runs a lightweight interval (e.g., every 15 seconds) only while at least one displayed entry is still within its 15-minute edit window, triggering a re-render so the score edit control disables promptly at the 15-minute mark.

### 4. Daily Average & 30-Day Trends Overview in `VisualSummary`
- **Decision:** Add pure selectors `getDailyMoodSummary(state, date)` and `getMoodTrendDays(state, today, 30)` (using `getDateRange(today, 30)` from `src/domain/dates.ts`) in `src/domain/mood.ts`. Render the 30-day daily average mood overview as a compact, accessible section inside `VisualSummary` alongside the habit completion trends, with neutral/empty cells for days with no entries and interactive tooltips/selection synced with `onSelectDate`.
- **Rationale:** Keeps all 30-day / multi-week trend visuals in one cohesive trends area (`VisualSummary`) and reuses the existing `onSelectDate` navigation and CSS token system.
- **Alternative considered:** Adding a separate top-level page/tab for mood trends. Rejected to preserve the single-page layout and satisfy the requirement to show the 30-day overview within the same trends area used by the habit tracker.

### 5. UI Placement for Mood Check-In & Daily Entries
- **Decision:** Render a dedicated `MoodSection` component on the main page (e.g., between `VisualSummary` and `DayBoard` or collapsible card) showing:
  - Today's real-time 1–10 visual mood check-in picker (ascending `1 — Devastated` to `10 — Thriving`, each showing its visual indicator/emoji, number, label, and accessible description) plus optional initial note field when `date === today`.
  - On past or future dates (`date !== today`), hide/disable new mood score submission with a clear message ("Mood check-ins can only be logged for Today"), while still displaying that day's average mood (if any), existing entries, unrestricted note add/edit/delete, and unrestricted entry deletion.

## Risks / Trade-offs

- **Client clock skew** → `isMoodScoreEditable` relies on `Date.now()` vs `entry.createdAt`; if a user manually changes their system clock, the 15-minute window follows local clock time. Acceptable for a client-side `localStorage` app with no backend; guard against negative elapsed time (`elapsed >= 0 && elapsed < MOOD_EDIT_WINDOW_MS`).
- **Visual density in `VisualSummary`** → Adding a 30-day mood overview alongside the 12-week habit heatmap could crowd smaller screens. Mitigation: stack cleanly on narrow viewports with responsive CSS Grid/Flex rules and reuse `tokens.css` spacing/color tokens.
- **Emoji rendering variance across OSes** → Standard emojis render slightly differently across platforms. Mitigation: pair every visual indicator/emoji with its numeric score (`1`–`10`), curated label, and accessible description (`title` / `aria-label` / visible legend).
