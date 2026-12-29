# Proposal

## Why

The standalone Journal composer already has a template selector (`templateId`) wired through persistence, cloud sync, and JSON backups, but it only offers `Freeform (Blank)`. Seeding 5 evidence-backed starter templates lets users begin structured entries immediately while keeping `Blank / Freeform` as the default.

## What Changes

- Add a static template catalog in `src/data/journalTemplates.ts` containing 5 starter templates (`expressive-writing`, `cbt-thought-record`, `interstitial-journaling`, `bullet-rapid-log`, `stoic-reflection`) alongside `Blank / Freeform` (`id: null`, default). Each template's `starterHtml` uses only safe allowlisted HTML tags (`p`, `strong`, `em`, `u`, `ul`, `ol`, `li`).
- Update the `unified-journal` composer to use copy-on-select behavior: selecting a template inserts its sanitized `starterHtml` into the composer and sets `templateId` on the saved entry. If the composer already contains unsaved text, prompt the user to confirm before replacing the composer content (or cancel to keep existing text and the current selection).
- Keep all existing saved journal entries (`templateId: null` or any existing string) intact and preserve `templateId` through JSON backup export/restore (`BackupModal`, `src/domain/backup.ts`), `localStorage`, and Supabase sync without schema or storage-key changes.

### Non-Goals

- Do **not** modify existing Mood, Work Stress, Home Stress, or Migraine score rules (such as 15-minute edit locks).
- Do **not** build a custom template-builder UI or store editable user-defined templates in Supabase in this change (deferred to Phase 2).
- Do **not** add new Supabase tables, SQL migrations, or `localStorage` keys.

## Capabilities

### New Capabilities

(None)

### Modified Capabilities

- `unified-journal`: Extend the `Extensible Template Support for Journal Entries` requirement to define the 5 seeded starter templates, default `Blank / Freeform` selection, copy-on-select insertion, and confirmation guard when unsaved composer text is present.

## Spec Conflicts & Superseded Behavior

- Checked `openspec/specs/unified-journal/spec.md` and `openspec/specs/data-backup-restore/spec.md`:
  - `unified-journal` already specifies an extensible `templateId` metadata field and a template selector defaulting to blank/freeform. This change extends that requirement with concrete starter templates and copy-on-select replacement confirmation; no existing requirement is contradicted.
  - `unified-journal`'s `Local Draft Auto-Save and Unsaved-Change Indicators` requirement states that changing the template selector while the editor is empty does not store a draft. With copy-on-select, selecting a starter template inserts non-empty `starterHtml`, which becomes an active unsaved draft (while switching back to `Blank / Freeform` with an empty editor still stores no draft).
  - `data-backup-restore` already validates, exports, and restores `templateId` (`string | null`, `<= 128` chars) idempotently; no spec delta is required for `data-backup-restore`.

## Data Compatibility & Migration Impact

- **Persisted shape:** Unchanged. `JournalEntry.templateId` (`string | null`, max 128 chars) already exists in `src/domain/journal.ts`, `src/storage/journalStorage.ts`, `src/domain/backup.ts`, `src/storage/cloudRepository.ts`, and `supabase/migrations/` (`journal_entries.template_id`, `replace_user_data`).
- **Supabase & `localStorage`:** No SQL migration and no `localStorage` key changes are required.
- **Data-integrity checklist:**
  1. **Historical preservation:** Existing saved entries with `templateId: null` (or unknown/future string IDs) load, render, edit, and re-export without mutation.
  2. **Replay idempotency:** Exporting and re-importing JSON backups containing both `templateId: null` and seeded `templateId` values reaches an exact fixed point without duplicates or normalization drift.
  3. **Safe sanitization & draft isolation:** Template `starterHtml` uses only allowlisted tags, passes through `sanitizeJournalHtml`, and local unsaved drafts remain excluded from cloud sync and JSON backups.

## Impact

- New file: `src/data/journalTemplates.ts`
- Updated files: `src/domain/journal.ts` (wire `JOURNAL_TEMPLATES` / helper), `src/components/JournalSection.tsx` (copy-on-select + replace confirmation UI), and tests (`src/domain/journal.test.ts`, `src/components/JournalSection.test.tsx`, `src/dataIntegrity.test.ts`).
- No backend, Supabase schema, or `localStorage` key changes.
