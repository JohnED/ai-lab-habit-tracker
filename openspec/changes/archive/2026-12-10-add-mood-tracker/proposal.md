# Proposal

## Why

Users track daily habits in the app but currently have no way to capture point-in-time emotional state alongside their routines or see how daily mood trends over time. Adding a lightweight, client-side Mood Tracker lets users log real-time mood check-ins on a curated 1–10 visual scale with optional journal-ready notes and review daily and 30-day average mood trends right alongside their habit trends—without introducing a backend or building a full journaling suite or mood heatmap UI yet.

## What Changes

- Add a curated 10-point low-to-high mood scale (`1` Devastated through `10` Thriving) with distinct visual indicators/emojis and accessible labels/descriptions:
  - `1` — **Devastated:** Deeply overwhelmed, defeated, or hit hard by a setback.
  - `2` — **Exhausted:** Mentally or physically worn out, running on empty.
  - `3` — **Anxious:** Tense, worried, restless, or carrying low-grade stress.
  - `4` — **Down:** Subdued, flat, or mildly disheartened without a sharp crisis.
  - `5` — **Unsettled:** Slightly off-kilter, distracted, or waiting for momentum to click.
  - `6` — **Neutral:** Even-keeled, balanced, and neither particularly down nor lifted.
  - `7` — **Content:** Relaxed, settled, and comfortable with how things are going.
  - `8` — **Focused:** Clear-headed, engaged, and ready to get things done.
  - `9` — **Energised:** Positive, buoyed, and feeling good momentum.
  - `10` — **Thriving:** Joyful, inspired, and firing on all cylinders.
- Support multiple real-time timestamped mood check-ins per day (captured at `now`), disallowing retrospective or future-dated mood score logging.
- Enforce a 15-minute edit window on mood scores after creation, locking the score thereafter while allowing mood entry deletion at any time.
- Allow adding, editing, and deleting an optional note on any mood entry at any time (even after the 15-minute mood score lock), stored with structured timestamp and entry metadata ready for a future chronological journal view.
- Calculate and display each day's average mood score and add a 30-day daily average mood overview in the existing trends area (`VisualSummary`).
- Persist mood entries and notes in browser `localStorage` with graceful fallback for missing or corrupted payloads and full timestamp metadata (ISO timestamp, local date, day of week, and hour of day) ready for a future day-of-week by hour-of-day heatmap.
- **Explicit non-goals (out of scope for this change):** no day-of-week / hour-of-day mood heatmap UI, no full multi-page journaling UI, and no backend server, authentication, or live external AI API calls.

## Capabilities

### New Capabilities
- `mood-tracking`: Point-in-time mood check-ins on a curated 1–10 low-to-high visual scale, 15-minute mood score edit lock with unrestricted entry deletion, unrestricted journal-ready notes, daily average and 30-day mood trend overview, and heatmap-ready client-side `localStorage` persistence.

### Modified Capabilities
- None. Existing `habit-tracking` and `habit-notes` requirements remain unchanged; the 30-day mood overview integrates alongside the existing habit trends area without altering habit completion, heatmap, or habit-note behavior.

## Spec Conflicts & Superseded Behavior

Checked all 8 active specs in `openspec/specs/` (`habit-board-layout`, `habit-card-category-and-grouping`, `habit-card-reordering`, `habit-categories`, `habit-lifecycle`, `habit-notes`, `habit-tracking`, `theme-mode`) and `openspec/changes/archive/`:
- **No conflicting or superseded requirements.**
- `habit-notes` defines a single optional note attached to a habit definition and remains independent of timestamped notes attached to mood entries.
- `habit-tracking` allows date navigation to past dates (for habit backfilling) and up to 30 days ahead (for habit planning). Mood tracking respects the same selected-date navigation for viewing daily summaries and managing notes on existing entries, while explicitly disallowing new retrospective or future-dated mood score submissions.

## Impact

- **Domain (`src/domain/`):** New pure mood domain module (types, curated 1–10 mood scale constants, entry creation/edit/delete/note operations, 15-minute lock evaluation, daily and 30-day average calculations, heatmap-ready local timestamp fields).
- **Storage (`src/storage/`):** New or extended client-side `localStorage` persistence layer with strict validation/sanitization and graceful recovery on missing or corrupted data.
- **Hooks (`src/hooks/`):** New hook (e.g., `useMoodTracker`) managing state, `localStorage` sync, and reactive lock-window checks.
- **UI (`src/components/`, `src/App.tsx`):** Mood check-in control and daily mood entry list (with score lock indicator, unrestricted note editor, and delete action), plus a 30-day daily average mood overview integrated into the trends area (`VisualSummary`), styled with existing tokens in `src/styles/tokens.css` and `src/styles/shared.module.css`.
- **Tests (`src/`):** Unit tests for mood domain logic, storage sanitization, and component/UI behavior (including 15-minute edit lock, unrestricted notes, and 30-day averages).
