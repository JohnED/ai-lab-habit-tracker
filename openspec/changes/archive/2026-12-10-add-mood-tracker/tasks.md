# Tasks

## 1. Mood Domain & Scale Logic

- [x] 1.1 Create `src/domain/mood.ts` defining `MoodScore` (`1`–`10`), `MoodDefinition`, `MOOD_SCALE` (with exact labels `Devastated` through `Thriving`, descriptions, and visual indicators/emojis in ascending 1–10 order), `MoodNote`, `MoodEntry`, `MoodState`, and `MOOD_EDIT_WINDOW_MS` (`15 * 60 * 1000`), and re-export from `src/domain/habits.ts`; verify TypeScript compiles with `npm run typecheck`.
- [x] 1.2 Implement pure mood domain operations in `src/domain/mood.ts`: `logMoodEntry` (always timestamped at `now` with ISO `createdAt`, local `date`, `dayOfWeek`, and `hourOfDay`), `isMoodScoreEditable` (strictly `< 15` minutes), `updateMoodScore` (rejecting locked entries via `Result`), `deleteMoodEntry` (unrestricted), `saveMoodNote` and `deleteMoodNote` (unrestricted, preserving `createdAt`/`updatedAt` chronological metadata), plus `getDailyMoodSummary` and `getMoodTrendDays` (30-day daily average series); verify with unit tests in `src/domain/mood.test.ts` covering all 10 scale entries, multiple daily check-ins, 14m59s vs 15m00s lock boundary, unrestricted note edits/deletes after lock, entry deletion recalculating averages, and empty-day handling.

## 2. Client-Side Storage & Hook

- [x] 2.1 Add `MOOD_STORAGE_KEY` (`habit-tracker:mood:v1`) and `src/storage/moodStorage.ts` (`parseMoodState`, `loadMoodState`, `saveMoodState`) reusing `src/storage/preferences.ts` helpers, with defensive validation/sanitization of mood scores, local date/weekday/hour metadata, and structured notes; verify with unit tests in `src/storage/moodStorage.test.ts` covering round-trip persistence and graceful recovery from missing, malformed, or partially invalid `localStorage` payloads.
- [x] 2.2 Implement `src/hooks/useMoodTracker.ts` managing `MoodState` in React state, persisting via `saveMoodState` in `useEffect` (never inside `setState` updaters), exposing actions (`logMood`, `updateMoodScore`, `deleteMoodEntry`, `saveMoodNote`, `deleteMoodNote`), and running a lightweight lock-window timer while any entry is within 15 minutes of creation; verify with hook/component tests confirming persistence across reloads and automatic lock transition after 15 minutes.

## 3. Mood Check-In & Daily Entry UI

- [x] 3.1 Build `src/components/MoodSection.tsx` and `src/components/MoodSection.module.css` (using `src/styles/tokens.css` and `src/styles/shared.module.css`) displaying the ascending 1–10 visual mood check-in picker with emojis/indicators, labels, and accessible descriptions, optional initial note input, daily average mood display, and the selected day's chronological mood entry list; enforce real-time-only logging when `date === today` (disabling new mood score submission on past and future dates), disable mood score editing once locked after 15 minutes, and keep note add/edit/delete and entry deletion available at all times; verify with component tests in `src/components/MoodSection.test.tsx` covering Today logging, past/future retrospective logging block, 15-minute score lock, unrestricted notes, and entry deletion.

## 4. 30-Day Mood Trends Overview & App Integration

- [x] 4.1 Integrate the 30-day daily average mood overview into `src/components/VisualSummary.tsx` and `src/components/VisualSummary.module.css` alongside the habit tracker trends area, showing daily averages with neutral/empty states for days without mood entries and interactive date selection/tooltips without rendering a day-of-week by hour-of-day mood heatmap UI; verify with updated tests in `src/components/VisualSummary.test.tsx`.
- [x] 4.2 Wire `useMoodTracker` and `MoodSection` into `src/App.tsx` (passing mood trend data into `VisualSummary` and keeping habit-tracker state/UI behavior unchanged); verify with integration tests in `src/App.test.tsx` covering end-to-end check-in, average recalculation on edit/delete, and persistence across remount.

## 5. Verification

- [x] 5.1 Run `openspec validate --strict` in the repo root and confirm `add-mood-tracker` passes with zero errors or warnings and no contradictory requirements remain in the delta specs.
- [x] 5.2 Run `npm run check` (lint, format:check, typecheck, test, build) and confirm all checks pass cleanly with no ESLint warnings and no mood heatmap UI, full journaling UI, or backend calls introduced.
