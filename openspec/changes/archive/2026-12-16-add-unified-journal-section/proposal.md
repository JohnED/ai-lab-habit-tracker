# Proposal

## Why

Notes recorded across Mood, Work Stress, Home Stress, and Migraine check-ins are currently scattered across separate tracker sections and buried per day, and there is no dedicated place to write freeform formatted journal entries. Adding a unified reverse-chronological Journal section at the bottom of the main page—while simplifying each tracker's inline note area to show only the latest note for the selected day—gives users a single, chronological reflection stream without cluttering daily check-in cards.

## What Changes

- **Bottom-of-page unified Journal section (newest first):** Add a Journal section at the bottom of `App` that aggregates all standalone journal entries and all date- and timestamped notes from Mood, Work Stress, Home Stress, and Migraine in reverse chronological order (newest first), normalizing any legacy note missing an explicit timestamp to its parent entry's timestamp (or local start-of-day if time is absent).
- **Accessible category filter tabs:** Add a `role="tablist"` bar along the top of the Journal section to switch between the combined `All` stream and standalone feeds for `Journal`, `Mood`, `Work Stress`, `Home Stress`, and `Migraines` (all sorted newest first).
- **Standalone rich-text journal entries with keyboard shortcuts:** Support creating, editing, and deleting standalone journal entries stamped with the exact local write-time date and timestamp (`createdAt`, plus `updatedAt` on edits—independent of the selected habit-tracker calendar day). Provide a lightweight, accessible formatting toolbar and shortcuts for bold (`Ctrl/Cmd+B`), italics (`Ctrl/Cmd+I`), underline (`Ctrl/Cmd+U`), numbered lists, and bullet points, sanitizing HTML to a strict safe-tag allowlist with no external WYSIWYG dependency.
- **Extensible template scaffolding:** Include an optional/nullable `templateId` field on standalone journal entries and a lightweight template selector slot in the composer defaulting to blank/freeform so future template libraries can be added without data migrations.
- **Tracker inline note simplification:** Update the inline note display in Mood, Work Stress, Home Stress, and Migraine sections so each displays only the last note taken on the selected day (with no leakage from previous days), while preserving all notes in `localStorage` and showing the full newest-first history in the bottom Journal section.
- **Persistence & backup integration:** Route standalone journal persistence through `src/storage/journalStorage.ts` and `src/hooks/useJournalTracker.ts` with schema versioning, backwards-compatible hydration, and full JSON export, validation, and atomic restore support in `BackupModal`.

### Non-Goals

- No backend server, database, authentication, or live external AI API calls—everything remains client-side in React + TypeScript + `localStorage`.
- No library of pre-written journal templates in this change—only the extensible `templateId` schema and default blank/freeform selector slot.
- No changes to existing score rules (such as the 15-minute edit locks or real-time timestamp rules on Mood, Work Stress, and Home Stress scores).

## Capabilities

### New Capabilities
- `unified-journal`: Bottom-of-page reverse-chronological Journal feed aggregating standalone rich-text journal entries and tracker notes, accessible category filter tabs, real-time timestamped standalone journal CRUD with safe-HTML formatting toolbar/shortcuts, extensible template scaffolding, and versioned `localStorage` persistence.

### Modified Capabilities
- `mood-tracking`: Simplify the Mood section's inline note display to show only the most recent note taken on the selected day while keeping all notes persisted and visible in the bottom Journal section; retire the "no journaling UI yet" scope-boundary clause.
- `stress-tracking`: Simplify the Work Stress and Home Stress sections' inline note display to show only the most recent note taken on the selected day while keeping all notes persisted and visible in the bottom Journal section; retire the "no journaling UI yet" scope-boundary clause.
- `migraine-tracking`: Simplify the Migraine section's inline note display to show only the most recent note taken on the selected day while keeping all onset and end notes persisted and visible in the bottom Journal section.
- `data-backup-restore`: Include standalone `journal` entries in JSON backup export, pre-restore validation, backwards-compatible import defaults, and atomic restore.

## Spec Conflicts & Superseded Behavior

- **`mood-tracking` (`Scope boundaries keep heatmap UI, full journaling UI, and backend out of scope`):** Previously stated that no multi-page journaling UI is rendered. This change introduces the single-page bottom-of-page Journal section (still no multi-page journal, no mood heatmap UI, and no backend).
- **`stress-tracking` (`Heatmap-Ready Client-Side Persistence and Backwards Compatibility`):** Previously noted no multi-page journal UI is rendered. This change surfaces stress notes in the bottom-of-page Journal section while keeping stress heatmaps, multi-page journals, and backends out of scope.
- **`mood-tracking`, `stress-tracking`, `migraine-tracking` inline note display:** Previously each check-in row rendered its note inline. This change simplifies inline note display per tracker section to show only the most recent note taken on the selected day, while preserving all check-in rows, score controls, 15-minute score locks, and full note history in `localStorage` and the bottom Journal section.

## Data Compatibility & Migration Impact

- **Backwards-compatible with zero destructive migration:** Standalone journal entries are stored under a new versioned `localStorage` key (`JOURNAL_STORAGE_KEY`, `version: 1`). Existing `localStorage` payloads without journal data hydrate cleanly to an empty standalone journal collection while immediately populating the Journal feed from existing Mood, Work Stress, Home Stress, and Migraine notes.
- **Deterministic legacy note timestamp fallback:** Any existing tracker note missing an explicit note timestamp falls back deterministically to its parent entry's `createdAt` timestamp (or local date key start-of-day if time is absent) during Journal aggregation without mutating stored records.
- **Backup compatibility:** `HabitTrackerBackupV1` adds an optional/defaulted `journal` section (`version: 1`, `entries: []`). Importing older v1 backups that omit `journal` deterministically initializes an empty journal collection without error or data loss.

## Impact

- **Domain (`src/domain/`):** New `src/domain/journal.ts` (types, safe-HTML sanitizer, standalone journal CRUD, unified feed aggregation/sorting/filtering, template scaffolding) re-exported via `src/domain/habits.ts`; updates to `src/domain/backup.ts` for `journal` backup/restore validation.
- **Storage (`src/storage/`):** New `JOURNAL_STORAGE_KEY` in `src/storage/preferences.ts`, new `src/storage/journalStorage.ts`, and updates to `src/storage/backupStorage.ts`.
- **Hooks (`src/hooks/`):** New `src/hooks/useJournalTracker.ts` and updates to `src/hooks/useBackupRestore.ts`.
- **UI (`src/components/`, `src/App.tsx`):** New `JournalSection` component (+ CSS module) mounted at the bottom of `App.tsx`; inline note simplification in `MoodSection`, `StressSection`, and `MigraineSection`; `BackupModal` summary/restore integration.
- **Tests:** Unit and component tests covering `journal` domain/storage/hook, `JournalSection`, inline note simplification in tracker sections, and `backup` round-trip/legacy import, reusing `src/test/helpers.ts`.
