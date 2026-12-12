# Proposal

## Why

Users can already track daily habits, mood, and migraines, but currently have no way to capture perceived demand and strain separately across their two main daily contexts—Work Stress and Home Stress—as pressures fluctuate throughout the day. Adding two independent, real-time stress trackers lets users record Work Stress and Home Stress check-ins on a 1–10 perceived-strain scale with optional journal-ready notes and review daily and 30-day average trends alongside their existing routines.

## What Changes

- **Independent Work Stress and Home Stress 1–10 trackers:** Provide separate check-in controls for **Work Stress** and **Home Stress** grounded in perceived demand and strain on an ordered `1` (lowest strain/calm) to `10` (highest strain/overwhelmed) scale with distinct visual indicators, labels, and accessible descriptions, allowing users to log either domain alone or both independently throughout the current day:
  - `1 — Calm`: Demands feel minimal, peaceful, and completely within your stride.
  - `2 — Unhurried`: Light, steady demands with plenty of breathing room.
  - `3 — Composed`: Normal everyday responsibilities handled comfortably without tension.
  - `4 — Engaged`: Noticeable workload or responsibilities, actively managed without strain.
  - `5 — Stretched`: Moderate demands requiring steady effort and attention to stay on top.
  - `6 — Pressured`: Competing demands or tight expectations creating noticeable mental tension.
  - `7 — Strained`: Heavy load pushing against your bandwidth; hard to fully switch off.
  - `8 — Taxed`: High, draining demands leaving very little margin for interruption.
  - `9 — Overloaded`: Excessive pressure exceeding comfortable capacity and causing acute strain.
  - `10 — Overwhelmed`: Maximum perceived strain; demands feel unsustainable and all-consuming.
- **Real-time timestamped check-ins only:** Capture the creation timestamp at submission time (`now`) and allow multiple check-ins per day for both Work Stress and Home Stress, while disallowing retrospective or future-dated stress score submissions.
- **15-minute stress score edit lock and unrestricted deletion:** Allow editing a stress entry's score only within 15 minutes of its creation timestamp, lock the score after 15 minutes have elapsed, and allow deleting any Work Stress or Home Stress entry at any time.
- **Unrestricted journal-ready notes:** Allow adding, editing, or deleting an optional note on any stress entry at any time (including after the 15-minute score lock), storing note timestamps, stress domain (`work` / `home`), and entry metadata ready for a future chronological journal view.
- **Daily averages, 30-day trend strips, and future heatmap metadata:** Calculate and display independent daily average scores for Work Stress and Home Stress alongside two 30-day daily average trend strips (`Last 30 days work stress` and `Last 30 days home stress`) in `VisualSummary`, while storing full local timestamp metadata (`createdAt` ISO-8601, local `YYYY-MM-DD` `date`, `dayOfWeek`, and `hourOfDay`) on every entry for a future day-of-week by hour-of-day stress heatmap.
- **Isolated versioned client-side persistence:** Persist stress entries in browser `localStorage` under a dedicated versioned key (`habit-tracker:stress:v1`) via `src/storage/` and hooks with graceful recovery from missing or corrupted payloads and backwards-compatible inclusion in client-side JSON backup/restore.
- **Non-Goals:**
  - Do not render a day-of-week / hour-of-day stress heatmap UI or build a full multi-page journaling suite in this change.
  - Keep everything strictly client-side in React + TypeScript + `localStorage` with no backend server, user authentication, or live external AI API calls required at check-in time.
  - Do not add auto-seeded built-in habit cards or alter habit scheduling, streak, or Shield mechanics in this change.

## Capabilities

### New Capabilities

- `stress-tracking`: Independent real-time Work Stress and Home Stress check-ins on a 1–10 perceived-strain scale with a 15-minute score edit lock, unrestricted entry deletion and journal-ready notes, independent daily and 30-day average trend strips, and heatmap-ready client-side `localStorage` persistence.

### Modified Capabilities

<!-- None: no existing baseline requirements are modified or retired. -->

## Spec Conflicts & Superseded Behavior

An audit of all 13 baseline specs in `openspec/specs/` (`form-accessibility`, `habit-board-layout`, `habit-card-category-and-grouping`, `habit-card-reordering`, `habit-categories`, `habit-lifecycle`, `habit-notes`, `habit-tracking`, `migraine-habit`, `migraine-tracking`, `mood-habit`, `mood-tracking`, `theme-mode`), `openspec/changes/archive/`, and the in-flight completed change `openspec/changes/add-json-backup-restore` found **no conflicting or superseded baseline requirements**:

- `mood-tracking` and `migraine-tracking` remain completely independent; `habit-notes` remains scoped to per-habit notes.
- `habit-tracking` date navigation (past dates and up to 30 days ahead) continues unchanged; Work Stress and Home Stress views show the selected date's averages and entries (with unrestricted note editing and entry deletion) while restricting new stress score logging strictly to `Today`.
- All new stress check-in and inline editor form controls will conform to `form-accessibility` (unique non-empty `id`, descriptive `name`, and matching `<label htmlFor>`).
- **Coordination with in-flight `add-json-backup-restore`:** Because `src/domain/backup.ts` and `src/storage/backupStorage.ts` already exist in the workspace to export and restore all persisted `localStorage` data, this change extends the backup payload with an optional backwards-compatible `data.stress` section (defaulting to an empty stress state on older backups).

## Data Compatibility & Migration Impact

- **Existing persisted records work as-is:** Existing `localStorage` keys (`habit-tracker:v1`, `habit-tracker:mood:v1`, `habit-tracker:migraine:v1`, `habit-tracker:theme`, `habit-tracker:group-by-category`) are untouched—no boot-time migration is required and zero existing habits, completions, schedule overrides, Shields, mood entries, migraine/Sumatriptan entries, or preferences are modified or dropped.
- **New versioned stress key and backwards-compatible backups:** Stress entries persist under `STRESS_STORAGE_KEY = 'habit-tracker:stress:v1'` (`version: 1`), initializing cleanly to `{ version: 1, entries: [] }` when absent or corrupted. Pre-stress JSON backups omitting `data.stress` remain valid and deterministically default to an empty `StressState` on import.

## Impact

- **Domain (`src/domain/`):** New pure `src/domain/stress.ts` (scale catalog, real-time check-in/edit/delete/note transitions, 15-minute lock check, daily and 30-day average selectors, chronological journal note extractor) re-exported via `src/domain/habits.ts`, plus optional `stress` section support in `src/domain/backup.ts`.
- **Storage (`src/storage/`):** `STRESS_STORAGE_KEY` constant in `src/storage/preferences.ts`, new `src/storage/stressStorage.ts` (`parseStressState`, `loadStressState`, `saveStressState`), and 6-key coverage in `src/storage/backupStorage.ts`.
- **Hooks (`src/hooks/`):** New `src/hooks/useStressTracker.ts` managing persistence, referentially stable actions, and active 15-minute lock updates.
- **UI & Styles (`src/components/`, `src/App.tsx`):** New `src/components/StressSection.tsx` + `StressSection.module.css` (independent Work Stress and Home Stress panels), two 30-day trend strips in `src/components/VisualSummary.tsx` + `VisualSummary.module.css`, stress summary count in `src/components/BackupModal.tsx`, and wiring in `src/App.tsx`.
- **Tests (`src/`):** Domain, storage hydration/sanitization, hook, component, visual summary, backup compatibility, and end-to-end tests reusing `src/test/helpers.ts`.
