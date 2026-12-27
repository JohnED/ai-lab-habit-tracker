# Proposal

## Why

`src/components/JournalSection.tsx` currently tracks composer and feed-row interactions with 7 separate React state hooks (`composerError`, `confirmDiscardNew`, `editingId`, `editingBaseUpdatedAt`, `editError`, `confirmDeleteId`, and `confirmDiscardEditId`). Because these flags are independent, impossible UI states are representable at runtime—for example, editing Entry A while confirming deletion of Entry B or confirming draft discard on Entry C, or holding an `editingId` with an empty `editingBaseUpdatedAt` string. Replacing those flags with two small discriminated unions makes mutual exclusivity and required edit metadata compile-time invariants.

## What Changes

- Refactor `src/components/JournalSection.tsx` internal interaction state from 7 separate `useState` flags into two discriminated unions:
  - `ComposerState` (`normal | error | confirm_discard`) for the new-entry composer.
  - `RowActionState` (`idle | editing | confirm_delete | confirm_discard_orphan`) for feed rows and orphaned edit drafts.
- Guarantee via TypeScript that only one row interaction can be active at a time (editing Entry A cannot coexist with confirming delete on Entry B or confirming discard on Entry C) and that `baseUpdatedAt` is always present whenever `rowAction.status === 'editing'`.
- Keep `JournalSectionProps`, draft autosave behavior, and all existing tests unchanged.
- Add a focused mutual-exclusivity interaction test in `src/components/JournalSection.test.tsx`.

## Capabilities

### New Capabilities

None. This is an internal component state refactor with no new system capabilities.

### Modified Capabilities

None. No requirements in `openspec/specs/unified-journal/spec.md` change. `skip_specs: true` is set in `.openspec.yaml`.

## Spec Conflicts & Superseded Behavior

None. Checked `openspec/specs/unified-journal/spec.md`: all 6 requirements (unified newest-first feed, category filter tabs, real-time standalone entries with rich text, extensible templates, persistence/backwards compatibility, and local draft auto-save) remain completely intact and unchanged.

## Data Compatibility & Migration Impact

None. Zero changes to `JournalState`, `JournalDraftState`, `localStorage`, Supabase tables, RPCs, or backup schemas. Existing persisted records and local drafts work as-is.

## Impact

- **Code:** `src/components/JournalSection.tsx`, `src/components/JournalSection.test.tsx`
- **APIs / Props:** No changes to `JournalSectionProps` or any hook/domain exports.
- **Storage / Database:** None.
