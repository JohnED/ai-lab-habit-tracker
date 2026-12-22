# Tasks

## 1. Journal Domain Model, Sanitizer & Unified Feed Aggregation

- [x] 1.1 Create `src/domain/journal.ts` with `JournalEntry`, `JournalState` (`version: 1`), `JournalTemplateOption` (defaulting to blank/freeform `templateId: null`), `JournalCategoryFilter`, `UnifiedJournalItem`, pure `sanitizeJournalHtml` (strict safe-tag allowlist stripping disallowed tags/attributes), standalone CRUD helpers (`addJournalEntry`, `updateJournalEntry`, `deleteJournalEntry`) returning `JournalStateResult` with write-time `createdAt`/`updatedAt`, and `buildUnifiedJournalFeed` (aggregating standalone entries + Mood, Work Stress, Home Stress, and Migraine onset/end notes newest-first with deterministic legacy timestamp fallback); re-export through `src/domain/habits.ts` and verify unit tests in `src/domain/journal.test.ts` pass.
- [x] 1.2 Add unit tests in `src/domain/journal.test.ts` covering safe-HTML allowlist sanitization (stripping `<script>`, `<iframe>`, `onerror`, etc., while preserving `<strong>`, `<em>`, `<u>`, `<ol>`, `<ul>`, `<li>`, `<p>`, `<br>`), newest-first sorting across all 5 sources, category filtering, legacy note timestamp fallback, and write-time `createdAt` preservation on edits; verify `npx vitest run src/domain/journal.test.ts` passes.

## 2. Journal Storage, Hook & Backup Integration

- [x] 2.1 Add `JOURNAL_STORAGE_KEY` to `src/storage/preferences.ts` and implement `src/storage/journalStorage.ts` (`loadJournalState`, `saveJournalState`) with schema versioning (`version: 1`) and graceful recovery from missing, malformed, or partial payloads; verify unit tests in `src/storage/journalStorage.test.ts` (reusing `src/test/helpers.ts`) pass, including hydration of legacy payloads without journal data and malformed/partial records.
- [x] 2.2 Implement `src/hooks/useJournalTracker.ts` with referentially stable actions (`addJournalEntry`, `updateJournalEntry`, `deleteJournalEntry`, `replaceJournalState`) using `stateRef` and `useEffect` persistence; verify hook tests in `src/hooks/useJournalTracker.test.tsx` pass.
- [x] 2.3 Extend `src/domain/backup.ts`, `src/storage/backupStorage.ts`, `src/hooks/useBackupRestore.ts`, and `src/components/BackupModal.tsx` to include `journal` in export, pre-restore validation, backwards-compatible legacy v1 import defaults (`createEmptyJournalState()`), and atomic restore/rollback; verify `src/domain/backup.test.ts`, `src/storage/backupStorage.test.ts`, `src/hooks/useBackupRestore.test.tsx`, and `src/components/BackupModal.test.tsx` pass.

## 3. Unified Journal UI Component

- [x] 3.1 Create `src/components/JournalSection.tsx` and `src/components/JournalSection.module.css` using tokens from `src/styles/tokens.css` and shared primitives from `src/styles/shared.module.css`, implementing the bottom-of-page Journal section with accessible `role="tablist"` category filter tabs (`All`, `Journal`, `Mood`, `Work Stress`, `Home Stress`, `Migraines`), newest-first feed cards with date/time/category badge, empty state, template selector slot (defaulting to blank/freeform), and lightweight rich-text composer/editor with formatting toolbar and keyboard shortcuts (`Ctrl/Cmd+B`, `Ctrl/Cmd+I`, `Ctrl/Cmd+U`, numbered lists, bulleted lists) plus accessible `id`/`name`/`<label>` associations; verify `src/components/JournalSection.test.tsx` passes.
- [x] 3.2 Wire `useJournalTracker` and `<JournalSection />` at the bottom of `src/App.tsx` (and connect `journal.replaceJournalState` in `useBackupRestore`'s `onRestore`); verify `src/App.test.tsx` passes.

## 4. Tracker Inline Note Simplification

- [x] 4.1 Update `src/components/MoodSection.tsx`, `src/components/StressSection.tsx`, and `src/components/MigraineSection.tsx` so each tracker's inline note area displays only the most recent note taken on the selected day (with no previous-day note leakage on days with no notes), while preserving all check-in rows, 15-minute score locks, note editing/deletion, and full note persistence for the bottom Journal section; verify `MoodSection.test.tsx`, `StressSection.test.tsx`, and `MigraineSection.test.tsx` pass.

## 5. Final Verification Gate

- [x] 5.1 Run `openspec validate --strict` and confirm all delta specs pass with zero errors or warnings and no contradictory requirements remain.
- [x] 5.2 Run `npm run check` (`lint`, `format:check`, `typecheck`, `test`, `build`) and confirm all checks pass cleanly.
