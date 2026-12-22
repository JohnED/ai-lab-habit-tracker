## ADDED Requirements

### Requirement: Local Draft Auto-Save and Unsaved-Change Indicators
The system SHALL auto-save unsaved standalone journal text (new entries and inline edits) to sanitized local-only browser storage, restore drafts after reloads, restarts, or deployments, and flag unsaved drafts with an inline badge/discard control, a top-of-page jump banner, and an unload warning. Drafts SHALL be excluded from cloud sync and backups, cleared on save, discard, empty content, or sign-out cache clear, and recover safely from corrupted data.

#### Scenario: New-entry draft survives reload, restart, or deployment and is flagged
- **GIVEN** the user writes formatted text in the standalone Journal new-entry composer without clicking **Add journal entry**
- **WHEN** the page reloads, the app restarts, or a new frontend deployment loads
- **THEN** the sanitized draft text (and selected template) is restored into the composer
- **AND** an inline `Unsaved draft · saved locally` indicator with a **Discard** action is shown in the composer
- **AND** a compact banner near the top of the page indicates an unsaved journal draft and jumps to/focuses the Journal section when activated

#### Scenario: Formatting actions persist drafts and empty editors clear drafts cleanly
- **GIVEN** the user enters text in the composer and applies formatting via toolbar buttons or keyboard shortcuts (`Ctrl/Cmd+B`, `Ctrl/Cmd+I`, `Ctrl/Cmd+U`)
- **WHEN** the user pauses typing, blurs the editor, hides the tab, or leaves the page
- **THEN** the formatted draft is saved locally without waiting solely for `input` events
- **AND** if the editor is emptied (including browser placeholder tags such as `<br>` or `<div><br></div>`) or the user only changes the template selector while the editor is empty, no draft is stored and no unsaved-change indicator is shown

#### Scenario: Save or two-step Discard clears the draft and all indicators
- **GIVEN** a non-empty unsaved journal draft exists
- **WHEN** the user saves the entry successfully, or clicks **Discard** and confirms **Confirm discard**
- **THEN** the draft is removed from local browser storage, the inline badge and top-of-page banner disappear, and the browser unload warning is disarmed
- **AND** canceling the discard step leaves the draft intact

#### Scenario: Inline edit draft survives reload and handles concurrent entry changes safely
- **GIVEN** the user edits an existing standalone journal entry without clicking **Save changes**
- **WHEN** the page reloads while the underlying entry is unchanged
- **THEN** the edit draft is preserved locally and surfaced with **Restore draft** / **Discard** actions (or restored directly into the editor when opening Edit)
- **AND** if the underlying entry was edited or deleted on another device while the draft existed, the app preserves the draft and prompts **Restore draft** or **Discard** rather than silently overwriting newer saved content

#### Scenario: Warn before closing or reloading when unsaved draft content exists
- **GIVEN** at least one non-empty unsaved journal draft exists (new entry or inline edit)
- **WHEN** the user attempts to close or reload the browser tab
- **THEN** the app triggers the browser's unload confirmation prompt (`beforeunload`)

#### Scenario: Exclude drafts from backups and cloud sync, wipe on cache clear, and sanitize unsafe HTML
- **GIVEN** a local journal draft exists (or draft storage contains malformed JSON or disallowed HTML such as `<script>` or `onerror` attributes)
- **WHEN** the user exports a JSON backup, syncs to cloud storage, clears local cache on sign-out, or loads the app
- **THEN** drafts are excluded from backup exports and cloud sync, cleared when local cache is wiped on sign-out, stripped of disallowed tags/attributes before saving or rendering, and recovered gracefully to an empty draft state if malformed without affecting saved journal, habit, mood, stress, or migraine records
