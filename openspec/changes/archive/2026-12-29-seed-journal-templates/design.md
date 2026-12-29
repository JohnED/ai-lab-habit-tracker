# Design

## Context

See [proposal.md](./proposal.md) for motivation and scope.

### Spec-to-Code Cross-Check (No Drift Found)

- `src/domain/journal.ts` already defines `JournalTemplateOption`, `JOURNAL_TEMPLATES` (currently containing only `Freeform (Blank)` with `id: null`), `MAX_JOURNAL_TEMPLATE_ID_LENGTH = 128`, and `JournalEntry.templateId: string | null`.
- `src/storage/journalStorage.ts`, `src/domain/backup.ts`, and `src/storage/cloudRepository.ts` already validate, sanitize, persist, export, restore, and sync `templateId` (`string | null`, max 128 chars).
- `supabase/migrations/` already defines `journal_entries.template_id text` with `CHECK (template_id is null or length(template_id) <= 128)` and includes `template_id` in `replace_user_data`.
- `src/components/JournalSection.tsx` already renders `<select id="journal-template-select">` and tracks `templateId` in component state and local new-entry drafts (`useJournalDrafts.ts`).

Because `templateId` is already persisted end-to-end, this change requires **no** Supabase migration, **no** `localStorage` key changes, and **no** wire-format changes.

## Goals / Non-Goals

**Goals:**
- Provide 5 static, evidence-backed starter templates in `src/data/journalTemplates.ts` using only allowlisted HTML tags (`p`, `strong`, `em`, `u`, `ul`, `ol`, `li`), keeping `Blank / Freeform` (`id: null`) as the default.
- Implement copy-on-select composer insertion with an inline confirmation guard when unsaved text is present.
- Preserve backwards compatibility with `templateId: null` and unknown `templateId` values across hydration, edits, cloud sync, and JSON backup round-trips.

**Non-Goals:**
- Custom template-builder UI or Supabase-persisted user templates (deferred to Phase 2).
- Any changes to Mood, Work Stress, Home Stress, or Migraine score rules (such as 15-minute edit locks).
- Changes to Supabase schema, RLS policies, `replace_user_data`, or `localStorage` keys.

## Decisions

### 1. Static Template Catalog Now; Custom Template Builder in Phase 2
- **Decision:** Store the 5 starter templates as a pure TypeScript constant in `src/data/journalTemplates.ts`, re-exported/wired into `JOURNAL_TEMPLATES` in `src/domain/journal.ts`.
- **Rationale:** `journal_entries.template_id` is already a freeform nullable `text` column (`<= 128` chars) with no foreign-key constraint. Shipping static templates now delivers immediate value with zero migration risk, zero RLS/sync surface area, and full offline availability. A Phase 2 custom template builder can later store user templates in a new `journal_templates` table and merge them into the selector without migrating any existing `journal_entries` rows.
- **Alternative considered:** Building a CRUD template-builder UI + Supabase `journal_templates` table + Realtime sync + backup schema extension now. Rejected as unnecessary complexity before validating which templates are actually used.

### 2. Copy-on-Select with Inline Discriminated-Union Confirmation
- **Decision:** Extend `ComposerState` in `src/components/JournalSection.tsx` with a `confirm_template_replace` variant:
  ```ts
  type ComposerState =
    | { status: 'normal' }
    | { status: 'error'; error: string }
    | { status: 'confirm_discard' }
    | { status: 'confirm_template_replace'; pendingTemplateId: string };
  ```
- **Rationale:** Matches the existing two-step inline `confirm_discard` pattern in `JournalSection.tsx`, avoids blocking `window.confirm()` dialogs, stays keyboard-accessible, and uses exhaustive `switch` handling.
- **Behavior:**
  - When the composer has no meaningful plain text (`extractPlainText(composerRef.current.innerHTML)` is empty), selecting a template immediately sets `templateId`, writes `sanitizeJournalHtml(template.starterHtml)` into `composerRef.current.innerHTML`, and persists the draft (or clears it if switching to `Blank / Freeform`).
  - When the composer has unsaved text, selecting a different template enters `{ status: 'confirm_template_replace', pendingTemplateId }` without mutating the editor or `templateId` yet. Confirming applies the new template's sanitized `starterHtml`, updates `templateId`, and saves the draft; cancelling returns to `{ status: 'normal' }` with existing text and `templateId` untouched.

### 3. Safe Allowlisted HTML & Sanitization at Sink
- **Decision:** Author every template's `starterHtml` using only `p`, `strong`, `em`, `u`, `ul`, `ol`, `li` tags (no attributes, no headings, no inline styles) and pass it through `sanitizeJournalHtml` before writing to `composerRef.current.innerHTML`.
- **Rationale:** Guarantees zero XSS risk, 100% compatibility with the existing `DOMParser` allowlist sanitizer, and clean round-trip fidelity when saving and re-rendering entries.

## Risks / Trade-offs

- **[Risk] Accidental overwrite of user-written text when changing templates** → Mitigated by checking `extractPlainText(composerRef.current.innerHTML)` and requiring explicit inline confirmation whenever non-empty text exists.
- **[Risk] Draft persistence interaction when selecting a template** → Selecting a starter template inserts non-empty text, so `onSaveNewDraft` persists it as an active local draft (so reloading doesn't lose the chosen template); discarding or clearing the editor clears the draft as before.
- **[Risk] `src/domain/` purity rule** → `src/data/journalTemplates.ts` must remain pure TypeScript with no React, DOM, storage, or Supabase imports so `src/architecture.test.ts` stays green.
