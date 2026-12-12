# Design

## Context

See [proposal.md](./proposal.md) for motivation and [specs/stress-tracking/spec.md](./specs/stress-tracking/spec.md) for behavioral requirements.

The habit tracker is a client-side React + TypeScript + Vite SPA organized into pure domain modules (`src/domain/` re-exported through `src/domain/habits.ts`), isolated `localStorage` persistence (`src/storage/`), reactive state hooks (`src/hooks/`), and CSS Modules styled with tokens from `src/styles/tokens.css` and shared primitives from `src/styles/shared.module.css`.

### Spec-to-Code Cross-Check

Cross-checking all 13 baseline specs in `openspec/specs/` against `src/` before designing:

- `src/domain/mood.ts`, `src/storage/moodStorage.ts`, `src/hooks/useMoodTracker.ts`, and `src/components/MoodSection.tsx` match `mood-tracking` (`15`-minute score lock, real-time check-ins, unrestricted journal-ready notes, local `date`/`dayOfWeek`/`hourOfDay` metadata, and 30-day trend overview in `VisualSummary`).
- `src/components/VisualSummary.tsx` renders the 12-week habit heatmap alongside 30-day strips (`Last 30 days mood`, `Last 30 days migraines & intensity`, `Last 30 days Sumatriptan (Tablets taken)`) synced to `onSelectDate`.
- `src/App.test.tsx` (`assertAllDocumentFormFieldsValid`) enforces `form-accessibility` across every rendered `<input>`, `<select>`, and `<textarea>` in the document.
- **In-flight workspace alignment (`add-json-backup-restore`):** `openspec/changes/add-json-backup-restore/` (`10/10` tasks complete, awaiting archive) has already implemented `src/domain/backup.ts`, `src/storage/backupStorage.ts`, `src/hooks/useBackupRestore.ts`, and `src/components/BackupModal.tsx`. Extending those modules with an optional backwards-compatible `stress` dataset (`habit-tracker:stress:v1`) ensures JSON backup/restore stays complete without bumping `BACKUP_SCHEMA_VERSION`.

## Goals / Non-Goals

**Goals:**

- Model Work Stress and Home Stress cleanly in a pure domain module (`src/domain/stress.ts`) with a curated 1–10 perceived-strain scale (`1` Calm through `10` Overwhelmed), domain-enforced real-time logging (`now`), 15-minute score edit lock, unrestricted entry deletion and note CRUD, journal-ready chronological note extraction, and heatmap-ready local timestamp fields.
- Isolate persistence in `src/storage/stressStorage.ts` under a dedicated versioned key (`STRESS_STORAGE_KEY = 'habit-tracker:stress:v1'`) with defensive sanitization and seamless optional inclusion in `src/storage/backupStorage.ts`.
- Render independent Work Stress and Home Stress check-in panels (`src/components/StressSection.tsx`) and two 30-day daily average strips (`Last 30 days work stress` and `Last 30 days home stress`) in `VisualSummary`, using strain-appropriate visual polarity (`low` = calm green, `mid` = amber, `high` = danger red) and full `form-accessibility` compliance.

**Non-Goals:**

- Rendering a day-of-week by hour-of-day stress heatmap component.
- Building a full multi-page journaling suite or cross-tracker journal viewer.
- Adding a backend server, authentication, cloud sync, or live external AI API calls.
- Adding auto-seeded built-in stress habit cards or modifying habit scheduling, streak, Shield, or habit-note behavior.

## Decisions

### 1. Dedicated Storage Key (`habit-tracker:stress:v1`) with Unified Multi-Domain State

- **Choice:** Persist both Work Stress and Home Stress entries under a single dedicated versioned key (`STRESS_STORAGE_KEY = 'habit-tracker:stress:v1'`) via `src/storage/stressStorage.ts`, using:
  ```ts
  export type StressDomain = 'work' | 'home';
  export type StressScore = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

  export interface StressNote {
    text: string;
    createdAt: string; // ISO-8601 timestamp
    updatedAt: string; // ISO-8601 timestamp
  }

  export interface StressEntry {
    id: string;
    domain: StressDomain;
    score: StressScore;
    createdAt: string; // ISO-8601 timestamp captured at submission (`now`)
    date: DateKey; // Local YYYY-MM-DD (via formatLocalDate)
    dayOfWeek: number; // Local 0 (Sun) - 6 (Sat)
    hourOfDay: number; // Local 0 - 23
    note?: StressNote;
  }

  export interface StressState {
    version: 1;
    entries: StressEntry[];
  }
  ```
- **Rationale:** Keeps habit (`habit-tracker:v1`), mood (`habit-tracker:mood:v1`), and migraine (`habit-tracker:migraine:v1`) schemas completely untouched while unifying Work and Home entries under one versioned stress store. Storing `domain: 'work' | 'home'` on each entry makes per-domain filtering, combined chronological journal extraction (`getChronologicalStressNotes`), and future database table portability (a single `stress_entries` table with a `domain` column) clean and DRY.
- **Alternative considered:** Two separate `localStorage` keys (`habit-tracker:stress-work:v1` and `habit-tracker:stress-home:v1`). Rejected because it duplicates storage parsers, hooks, lock timers, and backup rollback keys for identical record structures.

### 2. Curated 1–10 Perceived-Strain Scale and Pure Domain Transitions (`src/domain/stress.ts`)

- **Choice:** Define `STRESS_DOMAINS = ['work', 'home'] as const`, `STRESS_EDIT_WINDOW_MS = 15 * 60 * 1000`, `STRESS_TREND_DAYS = 30`, and a frozen 10-point `STRESS_SCALE` (`1 — Calm` through `10 — Overwhelmed`, paired with distinct visual indicators/emojis and perceived-demand descriptions). Export pure transitions returning `StressStateResult<T>` (`{ state: StressState; result: Result<T> }`):
  - `logStressEntry(state, domain, score, noteText?, now?, id?)`: always derives `createdAt`, `date`, `dayOfWeek`, and `hourOfDay` from `now` (never from the selected calendar date).
  - `updateStressScore(state, entryId, score, now?)`: checks `isStressScoreEditable(entry, now.getTime())` (`elapsed >= 0 && elapsed < STRESS_EDIT_WINDOW_MS`) and rejects edits at `>= 15` minutes with `err(...)`.
  - `deleteStressEntry(state, entryId)`: unrestricted deletion at any time.
  - `saveStressNote(state, entryId, noteText, now?)` and `deleteStressNote(state, entryId)`: unrestricted note add/edit/delete preserving `note.createdAt` and updating `note.updatedAt`.
  - Selectors: `getStressEntriesForDate(state, domain, date)`, `getChronologicalStressNotes(state, domain?)` (returning `StressJournalRecord[]` with `entryId`, `entryCreatedAt`, `date`, `domain`, `stressScore`, `noteText`, `noteCreatedAt`, `noteUpdatedAt`), `getDailyStressSummary(state, domain, date)`, `getStressTrendDays(state, domain, today, totalDays)`, `formatStressAverage`, and `describeStressDay`.
- **Rationale:** Mirrors the proven `src/domain/mood.ts` architecture so boundary tests (14m59s vs 15m00s, local-time weekday/hour capture, chronological journal metadata) remain deterministic and side-effect free.

### 3. Strain Color Polarity and Separate 30-Day Trend Strips in `VisualSummary`

- **Choice:** Classify `DailyStressSummary['level']` using inverted polarity compared to mood because lower stress is better and higher stress indicates acute strain:
  - `'empty'`: no entries for that domain on that date (`--cell-empty-unscheduled`).
  - `'low'`: `average < 4.5` (calm green `--accent-primary`).
  - `'mid'`: `4.5 <= average < 7.5` (amber `--bonus-text`).
  - `'high'`: `average >= 7.5` (warning/danger red `--danger`).
- Render two separate 30-day interactive strips in `VisualSummary` (`Last 30 days work stress` with `data-work-stress-date` / `data-work-stress-level`, and `Last 30 days home stress` with `data-home-stress-date` / `data-home-stress-level`), reusing the existing strip layout, hover/focus tooltips, and `onSelectDate` selection.
- **Rationale:** Users immediately distinguish calm vs. high-strain days at a glance and compare Work Stress against Home Stress across the same 30-day window without mixing their averages.

### 4. Independent Dual-Panel Check-In UI (`StressSection`) and Form Accessibility

- **Choice:** Render `StressSection` containing two independent panels—**Work Stress Check-In** and **Home Stress Check-In**—each maintaining its own draft score, hover/focus description preview, optional note input, submit button (`Log work stress` / `Log home stress`), daily average badge (`Avg X.X / 10 (N check-in[s])` or `No work stress check-ins` / `No home stress check-ins`), and per-domain entry list with 15-minute lock badge, score editor, note editor, and delete controls.
- On non-Today dates (`date !== today`), hide the submission forms and display a clear real-time-only notice while keeping both domains' daily averages, entry lists, unrestricted note editing/deletion, and entry deletion accessible.
- Derive every `<input>` and `<select>` `id` from `useId()` scoped by `domain` and `entry.id` (for example `${sectionId}-${domain}-checkin-note`, `${sectionId}-${domain}-entry-${entry.id}-score`, `${sectionId}-${domain}-entry-${entry.id}-note`) with unique descriptive `name` attributes and matching `<label htmlFor>` elements (visually hidden `.sr-only` where compact) to guarantee zero duplicate IDs across simultaneous Work and Home forms/editors.
- `useStressTracker` mirrors `useMoodTracker` (persisting in `useEffect`, referentially stable actions via `stateRef`, plus a 15-second interval active only while at least one entry is within its 15-minute edit window, and `replaceStressState` for backup restore).

### 5. Schema Versioning, Default Fallbacks, and Backwards-Compatible Backup Integration

- **Stress storage schema:** `STRESS_STORAGE_KEY = 'habit-tracker:stress:v1'`, payload `{ version: 1, entries: StressEntry[] }`.
  - Missing key, non-JSON payload, or `version !== 1` -> initializes deterministically to `{ version: 1, entries: [] }`.
  - Individual malformed entries inside `habit-tracker:stress:v1` are filtered out defensively on boot (`parseStressState`), while missing optional `note` fields remain `undefined` and missing `note.updatedAt` falls back to `note.createdAt`.
- **JSON backup compatibility (`src/domain/backup.ts` & `src/storage/backupStorage.ts`):**
  - Keep `BACKUP_SCHEMA_VERSION = 1` (`format: 'habit-tracker-backup'`).
  - Include `stress: StressState` in `HabitTrackerBackupV1.data`, `NormalizedBackupData`, and `MANAGED_BACKUP_KEYS` (6-key atomic snapshot rollback).
  - Treat `data.stress` as optional on import (`undefined` -> deterministic default `createEmptyStressState()`) so pre-stress `v1` backups and legacy raw `TrackerState` `v1` snapshots import idempotently with zero data loss or retroactive mutation of existing habits, completions, overrides, Shields, mood entries, or migraine records.
  - Enforce strict record-level validation when `data.stress` IS present in an imported backup (valid `version === 1`, unique `id`, valid `domain` `'work' | 'home'`, integer `score` `1..10`, valid ISO `createdAt`, valid `date`/`dayOfWeek`/`hourOfDay`, valid optional `note`).

## Risks / Trade-offs

- **Vertical page length with two 10-point scales and two 30-day strips** -> Mitigation: Use compact responsive grid columns (`repeat(10, minmax(0, 1fr))` stepping down cleanly on narrower viewports) and consistent `tokens.css` spacing so Work Stress and Home Stress scan clearly without cluttering the Habit Board.
- **Client clock skew on 15-minute lock** -> Mitigation: Guard `isStressScoreEditable` with `elapsed >= 0 && elapsed < STRESS_EDIT_WINDOW_MS`, matching `mood-tracking`.
- **Interaction with unarchived `add-json-backup-restore` change** -> Mitigation: Keep `data.stress` strictly optional on import under `BACKUP_SCHEMA_VERSION = 1` so both changes compose cleanly regardless of archive order.

## Migration Plan

No boot-time migration is required for existing users: `habit-tracker:stress:v1` is a new isolated key and defaults cleanly to `{ version: 1, entries: [] }` when absent. All existing habit, mood, migraine, and preference keys remain untouched, and rollback simply removes the stress modules and UI integration without affecting prior persisted data.
