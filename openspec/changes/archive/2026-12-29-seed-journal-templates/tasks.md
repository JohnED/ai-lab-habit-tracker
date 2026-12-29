# Tasks

## 1. Static Starter Template Catalog & Domain Wiring

- [x] 1.1 Create `src/data/journalTemplates.ts` defining `JournalTemplateOption` (including `starterHtml`) and the 5 starter templates (`expressive-writing`, `cbt-thought-record`, `interstitial-journaling`, `bullet-rapid-log`, `stoic-reflection`) alongside `Blank / Freeform` (`id: null`, default), using only safe allowlisted HTML tags (`p`, `strong`, `em`, `u`, `ul`, `ol`, `li`); verify with a unit test in `src/domain/journal.test.ts` that all 5 IDs exist, `Blank / Freeform` is first/default, and `sanitizeJournalHtml(t.starterHtml)` matches `t.starterHtml` with zero stripped tags.
- [x] 1.2 Wire `JOURNAL_TEMPLATES` (and `getJournalTemplateById`) in `src/domain/journal.ts` to re-export from `src/data/journalTemplates.ts` while keeping `src/domain/` pure; verify `npx vitest run src/domain/journal.test.ts src/architecture.test.ts` passes.

## 2. Copy-on-Select Composer Behavior & Confirmation Guard

- [x] 2.1 Update `src/components/JournalSection.tsx` so selecting a template inserts its sanitized `starterHtml` into the empty composer and updates `templateId` + local draft state, and when the composer already contains unsaved text, transitions `ComposerState` to `{ status: 'confirm_template_replace', pendingTemplateId }` with accessible inline **Replace** and **Cancel** controls (leaving existing text and `templateId` intact on cancel); verify with component tests in `src/components/JournalSection.test.tsx`.
- [x] 2.2 Verify saving an entry after selecting a starter template persists the chosen `templateId` and sanitized HTML, and resets the composer cleanly; verify with `npx vitest run src/components/JournalSection.test.tsx`.

## 3. Backwards Compatibility, Backup Round-Trip & Full Verification

- [x] 3.1 Add adversarial historical-preservation and replay-idempotency tests in `src/dataIntegrity.test.ts` verifying that `templateId: null`, seeded template IDs (e.g., `cbt-thought-record`), and unknown future `templateId` values survive hydration, editing, and repeated JSON backup export/import idempotently without mutating historical entries or tracker score rules; verify with `npx vitest run src/dataIntegrity.test.ts src/domain/backup.test.ts`.
- [x] 3.2 Run `openspec validate --all --strict` and `npm run check` and confirm all checks pass cleanly.
