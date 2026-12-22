# Design

## Context

See [proposal.md](./proposal.md) for motivation and scope. The application is a client-side React + TypeScript + Vite SPA using plain CSS / CSS Modules (`src/styles/tokens.css`, `src/styles/shared.module.css`) and browser `localStorage` isolated behind `src/storage/` and `src/hooks/`.

### Spec-to-Code Cross-Check
- `src/domain/mood.ts` (`MoodEntry.note?: MoodNote` with `text`, `createdAt`, `updatedAt`) and `src/domain/stress.ts` (`StressEntry.note?: StressNote` with `text`, `createdAt`, `updatedAt`) already store structured note timestamps.
- `src/domain/migraine.ts` (`MigraineEntry.note?: string`, `MigraineEntry.endNote?: string`) stores plain-string onset and end notes without dedicated note timestamp fields; it has `date`, `startTime`, `endDate`, `endTime`, `createdAt`, and `updatedAt` on the parent entry.
- `src/domain/backup.ts` and `src/storage/backupStorage.ts` already support `tracker`, `mood`, `migraine`, `stress`, and `preferences` under `HabitTrackerBackupV1` (`schemaVersion: 1`) with atomic rollback on write failure.
- No spec-to-code drift blocks this design.

## Goals / Non-Goals

**Goals:**
- Provide a pure, side-effect-free `src/domain/journal.ts` module (re-exported via `src/domain/habits.ts`) for standalone journal CRUD, strict safe-HTML sanitization, extensible template metadata, and unified reverse-chronological feed aggregation/filtering across all 5 sources.
- Persist standalone journal entries behind `src/storage/journalStorage.ts` (`JOURNAL_STORAGE_KEY`, `version: 1`) and `src/hooks/useJournalTracker.ts` with referentially stable actions (`stateRef`) and `useEffect` persistence.
- Build an accessible, zero-dependency rich-text composer (`JournalSection`) supporting bold (`Ctrl/Cmd+B`), italics (`Ctrl/Cmd+I`), underline (`Ctrl/Cmd+U`), ordered lists, and unordered lists.
- Simplify inline note display in `MoodSection`, `StressSection`, and `MigraineSection` to show only the most recent note taken on the selected day.
- Integrate `journal` into `BackupModal` export, validation, legacy-safe import, and atomic restore.

**Non-Goals:**
- No external WYSIWYG editor library (e.g., TipTap, Quill, Slate, ProseMirror).
- No template library UI or pre-authored template catalog beyond the `templateId: string | null` field and default blank/freeform selector slot.
- No backend API, authentication, or changes to existing Mood/Stress 15-minute score edit locks.

## Decisions

### 1. Standalone Journal Data Model & Schema Versioning
- **Decision:** Define `JournalEntry` and `JournalState` in `src/domain/journal.ts`:
  ```ts
  export interface JournalEntry {
    id: string;
    /** Sanitized HTML string restricted to safe allowlisted tags. */
    contentHtml: string;
    /** Plain-text preview/fallback derived from contentHtml (for empty checks & accessibility). */
    plainText: string;
    /** ISO-8601 timestamp captured at write time (`now`), independent of selected calendar day. */
    createdAt: string;
    /** ISO-8601 timestamp updated on edits. */
    updatedAt: string;
    /** Local YYYY-MM-DD date key derived from `createdAt` using formatLocalDate. */
    date: DateKey;
    /** Extensible template identifier; null for default blank/freeform entries. */
    templateId: string | null;
  }

  export interface JournalState {
    version: 1;
    entries: JournalEntry[];
  }
  ```
- **Storage key:** `JOURNAL_STORAGE_KEY = 'habit-tracker.journal.v1'` in `src/storage/preferences.ts`.
- **Rationale:** Matches `MoodState`, `StressState`, and `MigraineState` conventions (`version: 1`, `entries[]`, local `DateKey`), keeps `templateId` ready for future templates without requiring migration, and remains directly portable to IndexedDB/Supabase.
- **Alternatives considered:** Storing journal entries inside `TrackerState` — rejected to avoid coupling unrelated domains and to match the existing per-tracker storage isolation pattern.

### 2. Lightweight Rich-Text Composer & Strict HTML Sanitization
- **Decision:** Use a `contentEditable` region paired with an accessible formatting toolbar (`Bold`, `Italic`, `Underline`, `Numbered list`, `Bulleted list`) and `onKeyDown` shortcut handling (`Ctrl/Cmd+B`, `Ctrl/Cmd+I`, `Ctrl/Cmd+U`), applying formatting via standard DOM selection/command helpers and sanitizing HTML on both input/save and render through a pure `sanitizeJournalHtml(html: string): string` function in `src/domain/journal.ts`.
- **Allowlist:** Only `<strong>`, `<b>`, `<em>`, `<i>`, `<u>`, `<ol>`, `<ul>`, `<li>`, `<p>`, `<br>` with zero attributes (all attributes including `style`, `class`, `onclick`, `onerror`, `href` are stripped; `<script>`, `<style>`, `<iframe>`, `<object>` and their contents are removed; other unknown tags are unwrapped to their text content). Normalize `<b>` → `<strong>` and `<i>` → `<em>` for clean semantic markup.
- **Rationale:** Zero new runtime dependencies, fast, predictable XSS protection, and straightforward to unit-test in jsdom/Vitest.
- **Alternatives considered:** Markdown-only textarea — rejected because the requirement specifies a rich-text formatting toolbar with `Ctrl/Cmd+B/I/U` and safe-HTML allowlist sanitization; heavy WYSIWYG packages — explicitly out of scope.

### 3. Unified Reverse-Chronological Feed Aggregation & Legacy Timestamp Fallback
- **Decision:** Build a pure `buildUnifiedJournalFeed({ journalState, moodState, stressState, migraineState, filter })` selector in `src/domain/journal.ts` returning `UnifiedJournalItem[]` sorted descending by `sortTimestampMs` (newest first), with deterministic tie-breaking by `id`.
  - Categories (`JournalCategoryFilter`): `'all' | 'journal' | 'mood' | 'work-stress' | 'home-stress' | 'migraines'`.
  - **Timestamp normalization:**
    - Standalone `JournalEntry`: uses `entry.createdAt` (retains original `createdAt` sort position on edits; displays `updatedAt` indicator if edited).
    - `MoodEntry.note`: uses `note.createdAt` if valid ISO timestamp, else falls back to `entry.createdAt`, else local start-of-day (`parseLocalDate(entry.date)`).
    - `StressEntry.note`: uses `note.createdAt` if valid ISO timestamp, else falls back to `entry.createdAt`, else local start-of-day (`parseLocalDate(entry.date)`).
    - `MigraineEntry.note` (onset) and `MigraineEntry.endNote` (end): each non-empty note emits a feed item. Onset note uses `entry.date` + `entry.startTime` (or `entry.createdAt` if no `startTime`, or local start-of-day); end note uses `entry.endDate ?? entry.date` + `entry.endTime` (or `entry.updatedAt`, or `entry.createdAt`).
- **Rationale:** Pure aggregation keeps tracker records as the single source of truth without duplicating tracker notes into `journalStorage`, guarantees zero retroactive mutation of legacy records, and ensures every entry has a valid local date and timestamp.

### 4. Tracker Inline Note Simplification
- **Decision:** Add a small pure helper (or per-section selector) to identify the single most recent note on `date` for Mood, Work Stress, Home Stress, and Migraine:
  - Within each tracker section, keep all check-in rows, score controls, 15-minute edit locks, and add/edit/delete note actions intact, while displaying only the most recent note taken on the selected `date` in the section's inline note display area.
  - When the selected `date` has no notes in that tracker, render the empty/add-note state with no leakage from earlier days.
- **Rationale:** Reduces visual clutter in daily check-in cards while preserving full note editing and surfacing complete history newest-first in the bottom Journal section.

### 5. Backup & Restore Integration
- **Decision:** Extend `HabitTrackerBackupV1.data` and `NormalizedBackupData` in `src/domain/backup.ts` with `journal: JournalState` (keeping `schemaVersion: 1`).
  - When importing older v1 backups that omit `data.journal`, default deterministically to `createEmptyJournalState()`.
  - Validate every `JournalEntry` in `data.journal.entries` (non-empty unique `id`, valid ISO `createdAt`/`updatedAt`, valid `DateKey` `date`, sanitized non-empty `contentHtml`, nullable string `templateId`).
  - Add `JOURNAL_STORAGE_KEY` to `MANAGED_BACKUP_KEYS` in `src/storage/backupStorage.ts` so atomic restore and rollback cover journal data.

## Risks / Trade-offs

- **`contentEditable` browser/jsdom quirks** → Keep formatting logic small and defensive, provide explicit toolbar button handlers + keyboard shortcut handlers, and test both `sanitizeJournalHtml` (pure unit tests) and composer interactions (component tests).
- **Large feeds over time** → Feed aggregation is pure and memoized with `useMemo` in `JournalSection`; for Phase 1 `localStorage` scale this is instantaneous.
- **Migraine entries with both onset and end notes** → Emitting separate feed items for `note` and `endNote` (distinguished by badge/sub-label) ensures neither note is hidden and both sort at their respective timestamps.

## Migration Plan

- No destructive migration is needed. On first load after deployment, `loadJournalState()` initializes `{ version: 1, entries: [] }` when `JOURNAL_STORAGE_KEY` is absent, while `buildUnifiedJournalFeed()` immediately displays all existing Mood, Work Stress, Home Stress, and Migraine notes newest-first.
- Pre-existing JSON backups without `journal` restore cleanly with an empty journal state.
