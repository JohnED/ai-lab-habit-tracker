# Design

## Context

See [proposal.md](./proposal.md) for motivation and [specs/unified-journal/spec.md](./specs/unified-journal/spec.md) for behavioral requirements.

The Journal section (`src/components/JournalSection.tsx`) sits at the bottom of `src/App.tsx` and uses uncontrolled `contentEditable` editors (`composerRef` and `editRef`) with `document.execCommand()` formatting buttons and `sanitizeJournalHtml()` (`DOMParser` allowlist reconstructor). Saved entries persist in Supabase Postgres (`public.journal_entries`) via `useCloudSync` with a local `localStorage` read cache (`habit-tracker:journal:v1`).

### Spec-to-Code Cross-Check

Cross-checking `openspec/specs/unified-journal/spec.md`, `data-backup-restore/spec.md`, and `cloud-auth-sync/spec.md` against `src/` surfaced no conflicting requirements and three implementation facts shaping this design:

1. **`MANAGED_BACKUP_KEYS` serves both backup export and cache clear (`src/storage/backupStorage.ts`):** `clearAllLocalData()` iterates the same array used by `applyBackupToStorage()`. Adding `JOURNAL_DRAFT_STORAGE_KEY` to a separate `LOCAL_ONLY_CACHE_KEYS` list wiped by `clearAllLocalData()` keeps drafts out of backup exports/restores while still wiping them on sign-out.
2. **`document.execCommand()` event inconsistency:** Formatting toolbar clicks mutate `contentEditable` DOM without consistently firing React `onInput` across browsers; draft persistence must flush explicitly after toolbar commands and keyboard formatting shortcuts.
3. **`sanitizeJournalHtml()` + `extractPlainText()` already exist (`src/domain/journal.ts`):** Both can be reused directly without re-declaring HTML parsers or plain-text helpers.

## Goals / Non-Goals

**Goals:**
- Prevent loss of in-progress standalone journal entries and inline edits across reloads, deployments, and tab/app restarts on the same device.
- Surface unsaved drafts both inline inside the Journal section and near the top of the page (since Journal sits at the bottom of `App.tsx`).
- Keep drafts strictly local-only, sanitized on both write and restore, and isolated behind `src/storage/`.

**Non-Goals:**
- Syncing drafts across devices via Supabase Postgres or Realtime (Option B explicitly deferred; zero SQL migrations or RLS changes required).
- Adding drafts for Mood, Stress, or Migraine tracker notes.
- Replacing `document.execCommand()` or adding a `Ctrl/Cmd+Enter` quick-save shortcut.

## Decisions

### 1. Versioned Local-Only Draft Schema (`habit-tracker:journal-draft:v1`)

- **Choice:** Add `JOURNAL_DRAFT_STORAGE_KEY = 'habit-tracker:journal-draft:v1'` in `src/storage/preferences.ts` and a dedicated storage module `src/storage/journalDraftStorage.ts` holding:
  ```ts
  export interface JournalNewEntryDraft {
    contentHtml: string;
    templateId: string | null;
    updatedAt: string; // ISO-8601
  }

  export interface JournalEditDraft {
    contentHtml: string;
    /** Snapshot of the entry's saved updatedAt when editing began, for conflict detection. */
    baseUpdatedAt: string;
    updatedAt: string; // ISO-8601
  }

  export interface JournalDraftState {
    version: 1;
    newEntry?: JournalNewEntryDraft;
    edits?: Record<string, JournalEditDraft>;
  }
  ```
- **Schema versioning & fallbacks:**
  - `loadJournalDrafts(storage)` requires `isRecord(parsed) && parsed.version === 1`; missing, corrupted, or wrong-version payloads return `{ version: 1 }`.
  - Each `newEntry` / `edits[entryId]` runs through `sanitizeJournalHtml()` and `extractPlainText()`. Empty plain text drops that draft entry. Missing or invalid `updatedAt` / `baseUpdatedAt` drops malformed records (or fails safely without touching saved journal data). `templateId` reuses `normalizeTemplateId()`.
  - `saveJournalDrafts(drafts, storage)` removes the key from `localStorage` (`removePreference`) whenever neither `newEntry` nor any `edits` key remains, keeping storage tidy.
  - No Supabase migration or RLS change is needed because drafts never leave the browser.
- **Rationale:** Matches existing storage module conventions (`journalStorage.ts`, `moodStorage.ts`, etc.), keeps backup payloads (`HabitTrackerBackupV1`) untouched, and provides exact conflict detection via `baseUpdatedAt` vs. live `entry.updatedAt`.

### 2. Debounced Save + Lifecycle Flushes via `src/hooks/useJournalDrafts.ts`

- **Choice:** Create a focused hook `useJournalDrafts(storage?)` exposing:
  - `drafts: JournalDraftState`
  - `hasUnsavedDrafts: boolean` and `unsavedDraftCount: number`
  - `saveNewDraft(contentHtml, templateId)` (debounced ~400 ms, or immediate via `flush` option)
  - `clearNewDraft()`
  - `saveEditDraft(entryId, contentHtml, baseUpdatedAt)` (debounced ~400 ms, or immediate via `flush` option)
  - `clearEditDraft(entryId)`
  - `flushPendingDrafts()` (cancels timer and commits latest buffered HTML immediately)
- **Flush triggers in `JournalSection.tsx`:**
  - `onInput` -> debounced save (~400 ms).
  - Toolbar button click (`applyFormatCommand`), `Ctrl/Cmd+B/I/U`, `onBlur`, `document.visibilitychange` (`hidden`), `window.pagehide` -> immediate flush.
  - Component unmount -> flush pending timer if non-empty.
  - Template dropdown change -> updates `newEntry.templateId` *only* if a non-empty `newEntry` draft already exists (never creates a draft for an empty editor).
- **Empty-editor normalization:** Before storing, sanitize and check `extractPlainText(sanitized)`. If empty (e.g., browser left `<br>` or `<div><br></div>`), clear the draft immediately rather than saving empty markup.
- **Rationale:** Keeping timer/ref buffering inside `useJournalDrafts` keeps `JournalSection` clean, avoids calling `localStorage` inside components or `setState` updaters, and keeps actions testable with fake timers in `useJournalDrafts.test.tsx`.

### 3. Unsaved Indicators, Jump Banner, and Two-Step Discard

- **Inline composer indicator (`JournalSection.tsx`):**
  - When `drafts.newEntry` exists, restore its sanitized HTML into `composerRef.current.innerHTML` and `templateId` on mount (re-sanitizing at the DOM sink), render a badge (`Unsaved draft · saved locally`) using `shared.module.css` (`.badgeMoved` or `.badgeSoft`), and render a two-step `Discard` -> `Confirm discard` / `Cancel` control (`.btnDangerGhost` / `.btnLink`, matching existing entry delete confirmation).
  - While editing an entry (`editingId === entryId`) and an edit draft exists for it, render the same inline badge and two-step discard control inside the edit composer.
- **Conflict-safe edit draft banner (`JournalSection.tsx`):**
  - For any `entryId` in `drafts.edits` not currently open in edit mode:
    - If the entry still exists in `journalState.entries` and `entry.updatedAt === draft.baseUpdatedAt`, clicking `Edit` restores the draft (with badge) OR shows a compact notice on that card (`Unsaved edit draft` with **Resume edit** / **Discard**).
    - If the entry's `updatedAt !== draft.baseUpdatedAt`, display a notice on that card warning that a newer saved version exists, with **Restore draft** (opens edit mode preloaded with the sanitized draft) and **Discard** (two-step confirm).
    - If the entry was deleted elsewhere (missing from `journalState.entries`), render a compact orphaned-draft notice inside the Journal section with its sanitized read-only preview, **Copy to new entry** (optional) or **Restore to composer** (only if empty, or **Restore as new draft**), and **Discard**. Keep it simple: **Discard** and **Use as new entry** (places sanitized draft in the new composer if empty, or asks to confirm replacing the existing new draft — or simpler, appends into the composer only when empty / lets user copy). Let's keep the baseline minimal and crisp: show a compact card with the sanitized draft text, **Move to new entry**, and two-step **Discard**.
- **Top-of-page jump banner (`App.tsx` + `App.module.css`):**
  - Lift `hasUnsavedDrafts` / `unsavedDraftCount` from `useJournalDrafts` in `App.tsx` (passing `drafts` + actions into `JournalSection`).
  - When `hasUnsavedDrafts` is true, render a compact dismiss-free `role="status"` banner near the top of `<main>` (right below the header/date nav) reading e.g. `Unsaved journal draft` / `2 unsaved journal drafts` with a **Jump to Journal** button that calls `scrollIntoView({ behavior: 'smooth', block: 'start' })` on `#journal-section-heading` and focuses the editor (or orphaned draft notice).
  - Use only CSS custom properties from `src/styles/tokens.css` and `shared.module.css` primitives, keeping WCAG AA contrast `>= 4.5:1` and `>= 24px` mobile touch targets.
- **`beforeunload` guard (`App.tsx` or `useJournalDrafts`):**
  - Register a `beforeunload` listener solely while `hasUnsavedDrafts` is true (`event.preventDefault(); event.returnValue = '';`).

### 4. Privacy, Sign-Out, and Error Handling

- **Sign-out cache wipe (`src/storage/backupStorage.ts`):** Add `const LOCAL_ONLY_CACHE_KEYS = [JOURNAL_DRAFT_STORAGE_KEY] as const;` and remove both `MANAGED_BACKUP_KEYS` and `LOCAL_ONLY_CACHE_KEYS` inside `clearAllLocalData()`. Keep `MANAGED_BACKUP_KEYS` unchanged so backup export/restore never includes transient drafts.
- **Storage quota/unavailable errors:** `saveJournalDrafts` returns `boolean` (using `writePreference` / `removePreference`); if `localStorage` throws or is full, fail gracefully without crashing the editor (and optionally show a subtle inline warning if persistence fails so the user knows to save manually).

## Risks / Trade-offs

- **Mobile OS kills tab without firing `beforeunload`:** Mitigated by ~400 ms debounced save plus `visibilitychange` (`hidden`) and `pagehide` flushes.
- **Cross-device edit draft conflict:** Mitigated by comparing `baseUpdatedAt` against live `entry.updatedAt` and requiring explicit **Restore draft** / **Discard** rather than silently clobbering Realtime updates.
- **Duplicate DOM state if user opens the app in two tabs on the same browser:** Out of scope for Option A (last write to `localStorage` wins on the same device).
- **Large pasted content hitting `localStorage` quota:** `sanitizeJournalHtml()` strips scripts/styles/attributes first; `writePreference` catches quota errors safely without crashing.
