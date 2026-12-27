# Tasks

## 1. Refactor Journal Interaction State

- [x] 1.1 Define `ComposerState` and `RowActionState` discriminated unions in `src/components/JournalSection.tsx` and replace the 7 separate interaction `useState` flags (`composerError`, `confirmDiscardNew`, `editingId`, `editingBaseUpdatedAt`, `editError`, `confirmDeleteId`, `confirmDiscardEditId`) along with their transition handlers (`handleSaveNew`, `handleDiscardNew`, `handleStartEdit`, `handleSaveEdit`, `handleDiscardEdit`, `handleMoveOrphanDraftToNew`) and `DiscardDraftControl` / delete / cancel bindings. Verify `JournalSectionProps` and draft autosave props are unchanged and TypeScript compiles cleanly.

## 2. Tests

- [x] 2.1 Add a mutual-exclusivity interaction test in `src/components/JournalSection.test.tsx` verifying that starting an edit on Entry A and then confirming delete on Entry B (or confirming discard on an orphaned/non-editing draft on Entry C) leaves only one row action active at a time. Verify existing and new tests in `JournalSection.test.tsx` pass.

## 3. Verification

- [x] 3.1 Run `npm run check` (`lint`, `format:check`, `typecheck`, `test`, `build`) and confirm all checks pass without errors or warnings.
- [x] 3.2 Run `openspec validate --all --strict` and confirm the change validates cleanly with `skip_specs: true` and no contradictory requirements.
