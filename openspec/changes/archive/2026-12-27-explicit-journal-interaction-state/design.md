# Design

## Context

See `proposal.md` for motivation. In `src/components/JournalSection.tsx`, composer and row-level UI state is currently split across 7 `useState` calls:

- Composer: `composerError: string | null`, `confirmDiscardNew: boolean`
- Rows / drafts: `editingId: string | null`, `editingBaseUpdatedAt: string`, `editError: string | null`, `confirmDeleteId: string | null`, `confirmDiscardEditId: string | null`

Draft persistence (`drafts`, `onSaveNewDraft`, `onClearNewDraft`, `onSaveEditDraft`, `onClearEditDraft`) and all `JournalSectionProps` are external to this state and remain unchanged. `openspec/specs/unified-journal/spec.md` matches the current component behavior with no spec-to-code drift affecting this refactor.

## Goals / Non-Goals

**Goals:**
- Replace the 7 separate interaction state hooks with `ComposerState` and `RowActionState`.
- Make mutually exclusive row interactions and required `baseUpdatedAt` during editing statically enforced by TypeScript.
- Keep `JournalSectionProps`, DOM semantics, CSS classes, accessibility attributes, draft autosave, and existing tests unchanged.

**Non-Goals:**
- Changing `JournalSectionProps` or moving draft storage/state out of existing hooks.
- Changing any `src/domain/`, `src/storage/`, or `supabase/` code.
- Adding new user-facing features or modifying validation error messages.

## Decisions

### 1. State Unions

Define both unions locally inside `src/components/JournalSection.tsx`:

```ts
type ComposerState =
  | { status: 'normal' }
  | { status: 'error'; error: string }
  | { status: 'confirm_discard' };

type RowActionState =
  | { status: 'idle' }
  | {
      status: 'editing';
      entryId: string;
      baseUpdatedAt: string;
      error?: string;
      confirmDiscard: boolean;
    }
  | { status: 'confirm_delete'; entryId: string }
  | { status: 'confirm_discard_orphan'; entryId: string };
```

*Rationale:* Separating `ComposerState` from `RowActionState` allows the new-entry composer (for example, showing a validation error or confirming discard of a new draft) to stay independent from feed-row actions while preventing conflicting states inside either zone. Grouping `entryId`, `baseUpdatedAt`, `error`, and `confirmDiscard` inside the `editing` variant eliminates impossible combinations like an empty `editingBaseUpdatedAt` or confirming discard on a different entry while editing.

*Alternative considered:* A single union combining composer and row states. Rejected because users can legitimately have a validation message or discard confirmation visible in the top composer while interacting with a feed card below.

*Alternative considered:* Keeping `confirmDiscardEditId` separate for non-editing feed cards with saved edit drafts. Rejected because the prompt and UI goal require mutually exclusive row actions—confirming discard on a saved entry's edit draft should transition via `confirm_discard_orphan { entryId }` (or close any other row action) rather than coexisting with editing or deleting another entry.

### 2. Transition Handlers

- **`handleSaveNew`**: Calls `onAddJournalEntry({ contentHtml, templateId: templateId || null })`. On failure, sets `composerState` to `{ status: 'error', error: result.error }`. On success, resets `composerState` to `{ status: 'normal' }`, clears `composerRef.current.innerHTML`, and calls `onClearNewDraft?.()`.
- **`handleDiscardNew`**: Clears `composerRef.current.innerHTML`, resets `composerState` to `{ status: 'normal' }`, and calls `onClearNewDraft?.()`.
- **`handleStartEdit(entryId, contentHtml, baseUpdatedAt)`**: Transitions `rowAction` directly to `{ status: 'editing', entryId, baseUpdatedAt, confirmDiscard: false }` (automatically clearing any previous edit error, delete confirmation, or discard confirmation on any row), then populates and focuses `editRef.current` in `requestAnimationFrame`.
- **`handleSaveEdit(entryId)`**: Calls `onUpdateJournalEntry(entryId, { contentHtml })`. On failure, updates `rowAction` (only if still editing that `entryId`) to set `error: result.error`. On success, sets `rowAction` to `{ status: 'idle' }` and calls `onClearEditDraft?.(entryId)`.
- **`handleDiscardEdit(entryId)`**: Sets `rowAction` to `{ status: 'idle' }` if the active `rowAction` targets `entryId` (`editing` or `confirm_discard_orphan`), and calls `onClearEditDraft?.(entryId)`.
- **`handleMoveOrphanDraftToNew(entryId, draftHtml)`**: Sanitizes and appends the orphan draft HTML into `composerRef.current`, calls `onSaveNewDraft?.(combined, templateId || null, true)`, resets `rowAction` to `{ status: 'idle' }` if it targets `entryId`, and calls `onClearEditDraft?.(entryId)`.

Other inline controls map cleanly:
- **New draft `DiscardDraftControl`**: `confirming` is `composerState.status === 'confirm_discard'`; request sets `{ status: 'confirm_discard' }`; cancel sets `{ status: 'normal' }`.
- **Card `Delete` / `Confirm delete` / `Cancel`**: Clicking `Delete` sets `rowAction` to `{ status: 'confirm_delete', entryId }`; `Cancel` sets `{ status: 'idle' }`; `Confirm delete` calls `onDeleteJournalEntry(entryId)`, clears the edit draft on success (or sets `composerState` to `{ status: 'error', error: res.error }` on failure, preserving existing behavior), and sets `rowAction` to `{ status: 'idle' }`.
- **Edit draft `DiscardDraftControl` (while editing)**: `confirming` is `isEditing && rowAction.confirmDiscard`; toggling updates `confirmDiscard` within the current `editing` state without losing `baseUpdatedAt` or `error`.
- **Edit draft `DiscardDraftControl` (non-editing card or orphaned draft)**: `confirming` is `rowAction.status === 'confirm_discard_orphan' && rowAction.entryId === entryId`; request sets `{ status: 'confirm_discard_orphan', entryId }`; cancel sets `{ status: 'idle' }`.
- **`persistEditDraft(entryId, immediate)`**: Guards on `rowAction.status === 'editing' && rowAction.entryId === entryId` and uses `rowAction.baseUpdatedAt` directly, eliminating the empty-string fallback check.

### 3. Storage & Schema Impact

None. Zero changes to `src/domain/`, `src/storage/`, `localStorage` keys, Supabase migrations, RLS policies, or backup payloads.

## Risks / Trade-offs

- **[Risk]** A user could previously trigger `confirmDiscard` on an orphaned draft while keeping an edit editor open on another entry. → **Mitigation:** Switching row actions intentionally closes the other action to guarantee mutual exclusivity; edit drafts remain auto-saved in local storage so no typed text is lost.
- **[Risk]** `persistEditDraft` called on blur when switching directly from editing Entry A to clicking Delete on Entry B could see the updated `rowAction` state in a stale closure. → **Mitigation:** Read `baseUpdatedAt` from the current `rowAction` when `rowAction.status === 'editing' && rowAction.entryId === entryId` so blur never persists a mismatched draft.
