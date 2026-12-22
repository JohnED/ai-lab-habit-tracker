# Tasks

## 1. Storage Layer & Privacy Isolation

- [x] 1.1 Add `JOURNAL_DRAFT_STORAGE_KEY = 'habit-tracker:journal-draft:v1'` to `src/storage/preferences.ts` and create `src/storage/journalDraftStorage.ts` (`JournalDraftState`, `JournalNewEntryDraft`, `JournalEditDraft`, `loadJournalDrafts`, `saveJournalDrafts`, `clearJournalDrafts`) reusing `isRecord`, `isValidIsoTimestamp`, `sanitizeJournalHtml`, `extractPlainText`, and `normalizeTemplateId`; remove the key when empty and verify `npm run typecheck` passes.
- [x] 1.2 Add `LOCAL_ONLY_CACHE_KEYS = [JOURNAL_DRAFT_STORAGE_KEY] as const` to `src/storage/backupStorage.ts` so `clearAllLocalData()` removes drafts on sign-out cache clear while `MANAGED_BACKUP_KEYS` (backup export/restore) stays unchanged; verify `src/storage/backupStorage.test.ts` confirms drafts are excluded from exports and wiped by `clearAllLocalData()`.
- [x] 1.3 Add unit tests in `src/storage/journalDraftStorage.test.ts` reusing `src/test/helpers.ts` (`memoryStorage`) covering missing/legacy storage (no draft key present), valid new-entry and edit drafts, malformed/wrong-version/partial payloads, XSS sanitization (`<script>`, `onerror`), empty placeholder HTML (`<br>`, `<div><br></div>`), and storage-unavailable/quota errors; verify with `npx vitest run src/storage/journalDraftStorage.test.ts src/storage/backupStorage.test.ts`.

## 2. Draft Auto-Save Hook & Unload Protection

- [x] 2.1 Create `src/hooks/useJournalDrafts.ts` managing `drafts`, `hasUnsavedDrafts`, `unsavedDraftCount`, `saveNewDraft` (debounced ~400 ms + immediate flush option), `clearNewDraft`, `saveEditDraft` (debounced ~400 ms + immediate flush option), `clearEditDraft`, and `flushPendingDrafts`, clearing drafts when `extractPlainText(sanitizedHtml)` is empty and keeping actions referentially stable via refs; wire a `beforeunload` listener only while `hasUnsavedDrafts` is true.
- [x] 2.2 Add unit tests in `src/hooks/useJournalDrafts.test.tsx` (using fake timers and `memoryStorage`) covering debounce timing, immediate flush, template-only changes on an empty composer not creating a draft, empty/whitespace clearing, `beforeunload` arming/disarming, and action referential stability; verify with `npx vitest run src/hooks/useJournalDrafts.test.tsx`.

## 3. Journal Section UI, Conflict Recovery, and Top-of-Page Banner

- [x] 3.1 Update `src/components/JournalSection.tsx` and `src/components/JournalSection.module.css` (tokens from `src/styles/tokens.css`, primitives from `src/styles/shared.module.css`, WCAG AA contrast, `>= 24px` mobile touch targets) to accept draft props/callbacks, restore sanitized new-entry draft HTML and template on mount, flush drafts on toolbar formatting clicks, `Ctrl/Cmd+B/I/U`, `onBlur`, `visibilitychange` (`hidden`), `pagehide`, and unmount, render the inline `Unsaved draft · saved locally` badge + two-step `Discard` / `Confirm discard` / `Cancel` control, and handle inline edit drafts including concurrent-edit conflict (`baseUpdatedAt !== entry.updatedAt`) and deleted-entry recovery (**Move to new entry** / two-step **Discard**).
- [x] 3.2 Wire `useJournalDrafts` into `src/App.tsx` and add a compact `role="status"` top-of-page unsaved-draft banner in `src/App.tsx` + `src/App.module.css` (`Unsaved journal draft` / `<N> unsaved journal drafts` with a **Jump to Journal** button scrolling to and focusing `#journal-section-heading` / `#journal-composer-editor`).
- [x] 3.3 Expand `src/components/JournalSection.test.tsx` and add an end-to-end test in `src/AppTrackers.test.tsx` covering new-entry draft restoration across reload/remount, toolbar formatting flush, empty `<br>` clearing, template-only non-draft behavior, two-step discard and cancel, save clearing drafts and indicators, inline edit draft conflict and deleted-entry recovery, XSS stripping on restore, and top-of-page jump banner visibility; verify with `npx vitest run src/components/JournalSection.test.tsx src/AppTrackers.test.tsx`.

## 4. Final Verification Gates

- [x] 4.1 Run `openspec validate add-journal-draft-autosave --strict` and `openspec validate --all --strict` and confirm zero errors, warnings, or contradictory requirements in the delta specs.
- [x] 4.2 Run `npm run check` (`lint`, `format:check`, `typecheck`, `test`, `build`) and confirm all checks pass with zero warnings.
