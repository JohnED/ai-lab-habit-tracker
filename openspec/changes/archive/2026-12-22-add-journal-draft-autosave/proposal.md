# Proposal

## Why

Standalone journal entries and inline edits live strictly in uncontrolled `contentEditable` DOM state until the user clicks **Add journal entry** or **Save changes**. Reloading after a new Cloudflare deployment, refreshing, or closing and reopening the app silently drops any unwritten notes—and because the Journal sits at the bottom of the page, unsaved content would also be easy to miss after reopening at the top.

## What Changes

- **Local-only journal draft auto-save (`habit-tracker:journal-draft:v1`):** Temporarily persist unsaved standalone journal text (both the new-entry composer and inline edits to existing entries) in browser `localStorage` behind a dedicated `src/storage/journalDraftStorage.ts` module. Drafts are sanitized via `sanitizeJournalHtml()` on save and restore, cleared when saved, explicitly discarded, or emptied (`extractPlainText()` returns `''`), and excluded from Supabase sync and JSON backup exports while being wiped by `clearAllLocalData()`.
- **Reliable flush triggers:** Save drafts on debounced `input` (~400 ms) and flush immediately on formatting toolbar clicks (`document.execCommand`), `Ctrl/Cmd+B/I/U`, `blur`, `visibilitychange` (hidden), and `pagehide`. Selecting a template on an empty new-entry composer does not create a draft.
- **Layered unsaved-change indicators:**
  - Inline badge (`Unsaved draft · saved locally`) and two-step `Discard` / `Confirm discard` control inside the composer (and inline edit form), matching the existing delete-confirmation pattern.
  - Compact top-of-page jump banner/pill (`Unsaved journal draft — Jump to Journal`) in `src/App.tsx` that scrolls to and focuses the Journal section so drafts remain visible immediately after reopening at the top of the page.
  - Browser `beforeunload` warning while any non-empty draft exists.
- **Safe conflict handling for inline edit drafts:** If an existing journal entry was edited or deleted on another device (via Realtime sync) while a local edit draft exists for that entry, preserve the draft and offer **Restore draft** / **Discard** rather than silently overwriting newer saved text.

## Capabilities

### New Capabilities

<!-- None: extends the existing `unified-journal` capability. -->

### Modified Capabilities

- `unified-journal`: Add a requirement defining local-only journal draft auto-save, restoration on reload/reopen/deploy, sanitization, discard/clear lifecycle, conflict-safe edit recovery, and unsaved-change indicators (inline badge, top-of-page jump banner, and `beforeunload` warning).

## Spec Conflicts & Superseded Behavior

An audit of all 17 baseline specs in `openspec/specs/` (`cloud-auth-sync`, `data-backup-restore`, `form-accessibility`, `habit-board-layout`, `habit-card-category-and-grouping`, `habit-card-reordering`, `habit-categories`, `habit-lifecycle`, `habit-notes`, `habit-tracking`, `migraine-habit`, `migraine-tracking`, `mood-habit`, `mood-tracking`, `stress-tracking`, `theme-mode`, `unified-journal`) and `openspec/changes/archive/` found **no conflicting or retired requirements**:

- `unified-journal`: Adds a new `ADDED` requirement (`Local Draft Auto-Save and Unsaved-Change Indicators`); existing requirements for reverse-chronological aggregation, filter tabs, write-time timestamps, sanitization, templates, and cloud/cache persistence remain unchanged.
- `data-backup-restore`: Unchanged—`habit-tracker:journal-draft:v1` is intentionally transient local UI state and excluded from `HabitTrackerBackupV1` exports/imports, while `clearAllLocalData()` removes it on sign-out cache clear.
- `cloud-auth-sync`: Unchanged—no Supabase schema migration, RLS policy, or Realtime table change is needed (Option A local-only drafts confirmed by the Product Owner).
- `form-accessibility`: Remains satisfied; no unlabeled form inputs are introduced.

## Data Compatibility & Migration Impact

- **No schema version bump or migration required:** Existing `habit-tracker:journal:v1` records, `journal_entries` rows in Supabase Postgres, `HabitTrackerBackupV1` JSON backups, and all habit/mood/stress/migraine records work identically without modification.
- **Safe fallback for missing/corrupt drafts:** Missing, malformed, or wrong-version `habit-tracker:journal-draft:v1` payloads recover cleanly to an empty draft state without affecting any saved journal entries or tracker data.
- **Historical integrity preserved:** Drafts never mutate saved entries until the user explicitly clicks **Add journal entry** or **Save changes**.

## Impact

- **Storage (`src/storage/`):** Add `JOURNAL_DRAFT_STORAGE_KEY = 'habit-tracker:journal-draft:v1'` in `src/storage/preferences.ts`; create `src/storage/journalDraftStorage.ts` (`loadJournalDrafts`, `saveJournalDrafts`, `clearJournalDrafts`, pure validators/sanitizers reusing `isRecord`, `isValidIsoTimestamp`, `sanitizeJournalHtml`, `extractPlainText`, `normalizeTemplateId`); include `JOURNAL_DRAFT_STORAGE_KEY` in `clearAllLocalData()` (but **not** in `MANAGED_BACKUP_KEYS` export/restore) in `src/storage/backupStorage.ts`.
- **Hooks & UI (`src/hooks/`, `src/components/`, `src/App.tsx`):** Optional `src/hooks/useJournalDrafts.ts` (or cohesive state inside `useJournalDrafts`) wired into `src/components/JournalSection.tsx` + `JournalSection.module.css` and surfaced via a compact jump banner in `src/App.tsx` + `src/App.module.css`.
- **Tests (`src/`):** New unit tests in `src/storage/journalDraftStorage.test.ts` and `src/hooks/useJournalDrafts.test.tsx` (if extracted); expanded component/integration tests in `src/components/JournalSection.test.tsx`, `src/storage/backupStorage.test.ts`, and `src/App.test.tsx` / `src/AppTrackers.test.tsx`.
- **Out of scope:** Cross-device cloud draft syncing (Option B), `Ctrl/Cmd+Enter` save shortcut, and drafts for Mood/Stress/Migraine tracker notes.
