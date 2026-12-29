# unified-journal Specification

## Purpose

Defines a unified reverse-chronological Journal section at the bottom of the application page that aggregates standalone rich-formatted journal entries alongside date- and timestamped notes from Mood, Work Stress, Home Stress, and Migraine trackers, provides accessible category filter tabs, prepares an extensible template architecture, and persists standalone journal entries in Supabase Postgres (`journal_entries`) backed by a browser `localStorage` read cache.

## Requirements

### Requirement: Bottom-of-Page Unified Journal Section (Newest First)
The system SHALL render a Journal section at the bottom of the main application page aggregating standalone journal entries and all date- and timestamped notes from Mood, Work Stress, Home Stress, and Migraine newest first, showing each entry's local date, time, source badge, and content, while normalizing legacy notes missing a time to parent creation time or `00:00` local start-of-day.

#### Scenario: Display aggregated entries newest first
- **GIVEN** the user has recorded notes across Mood, Work Stress, Home Stress, and Migraine check-ins as well as standalone Journal entries at different times
- **WHEN** the user views the Journal section at the bottom of the page
- **THEN** all entries are displayed in a unified feed sorted newest first, each showing its date, time, source category badge, and content

#### Scenario: Normalize legacy entries missing a standalone note timestamp
- **GIVEN** an existing tracker entry has a note without a dedicated note timestamp field (and another entry on the same local date is stamped at `09:00`)
- **WHEN** the Journal feed aggregates entries
- **THEN** the system falls back deterministically to the parent check-in's creation timestamp, or to `00:00` local start-of-day when time is absent, so the `09:00` entry sorts newer than a timeless legacy note on the same day without error

#### Scenario: Empty journal state
- **GIVEN** no standalone journal entries or tracker notes exist
- **WHEN** the user views the Journal section
- **THEN** the system renders a clear, non-crashing empty state inviting the user to add a journal entry

### Requirement: Category Filter Tabs Across Combined Journal
The system SHALL display accessible filter tabs (`role="tablist"`) along the top of the Journal section allowing the user to view either the combined stream (`All`) or each category standalone: `Journal`, `Mood`, `Work Stress`, `Home Stress`, and `Migraines`, each sorted newest first.

#### Scenario: Filter to a single standalone category tab
- **GIVEN** entries exist across multiple trackers and standalone journal entries
- **WHEN** the user selects one of the standalone tabs (`Journal`, `Mood`, `Work Stress`, `Home Stress`, or `Migraines`)
- **THEN** the feed updates to show only entries belonging to that selected category sorted newest first, while leaving all underlying persisted records intact

#### Scenario: Return to combined view
- **GIVEN** a standalone category tab is active
- **WHEN** the user selects the `All` tab
- **THEN** the feed displays all entries across all five sources sorted newest first

### Requirement: Real-Time Timestamped Standalone Journal Entries with Rich Text & Keyboard Shortcuts
The system SHALL allow users to create, edit, and delete standalone journal entries stamped with the exact local date and time they are written (`createdAt`, plus `updatedAt` on edits) independent of the selected habit-tracker calendar day. The editor SHALL provide an accessible formatting toolbar and shortcuts for bold (`Ctrl/Cmd+B`), italics (`Ctrl/Cmd+I`), underline (`Ctrl/Cmd+U`), numbered lists, and bulleted lists, sanitizing HTML to a strict safe-tag allowlist before persisting.

#### Scenario: Create a formatted journal entry stamped at write time
- **GIVEN** the user opens the standalone journal composer (even while viewing a past or future day in the habit tracker)
- **WHEN** the user writes an entry using bold, italics, underline, numbered lists, or bullet points via toolbar buttons or keyboard shortcuts (`Ctrl/Cmd+B`, `Ctrl/Cmd+I`, `Ctrl/Cmd+U`) and saves
- **THEN** the entry is persisted with its exact write-time local date and timestamp (`createdAt`), preserves safe formatting across reloads, and appears at the top of the newest-first Journal feed

#### Scenario: Edit or delete an existing standalone journal entry
- **GIVEN** a standalone journal entry exists
- **WHEN** the user edits its formatted content or deletes the entry
- **THEN** the updated entry (with updated `updatedAt` timestamp while retaining original `createdAt` sort position) is saved or removed in cloud storage and the local cache and immediately reflected in the Journal feed

#### Scenario: Sanitize disallowed HTML tags and attributes before persisting
- **GIVEN** a user pastes or inputs markup containing unsafe tags or event handlers (such as `<script>`, `<iframe>`, or `onerror`)
- **WHEN** the standalone journal entry is saved and rendered
- **THEN** disallowed tags and attributes are stripped while preserving allowed formatting tags (`<strong>`/`<b>`, `<em>`/`<i>`, `<u>`, `<ol>`, `<ul>`, `<li>`, `<p>`, `<br>`)

### Requirement: Extensible Template Support for Journal Entries
The system SHALL persist an optional nullable `templateId` on standalone journal entries and offer a template selector defaulting to `Blank / Freeform` (`null`) plus five static starter templates using only allowlisted safe HTML tags. Selecting a template SHALL copy its sanitized starter HTML into the composer, confirming before replacing unsaved text, while keeping existing `null` or unknown `templateId` entries intact.

#### Scenario: Create a freeform journal entry with template-ready schema
- **GIVEN** the standalone journal composer is in its default `Blank / Freeform` template state
- **WHEN** the user creates a standalone journal entry
- **THEN** the persisted record includes `templateId: null` alongside the sanitized formatted content and write-time timestamps

#### Scenario: Copy starter template markup into an empty composer on select
- **GIVEN** the standalone journal composer is empty
- **WHEN** the user selects one of the five starter templates (`expressive-writing`, `cbt-thought-record`, `interstitial-journaling`, `bullet-rapid-log`, or `stoic-reflection`)
- **THEN** the template's sanitized starter HTML (containing only allowlisted tags `p`, `strong`, `em`, `u`, `ul`, `ol`, `li`) is inserted into the composer
- **AND** saving the entry persists the selected `templateId` metadata on the saved `JournalEntry`

#### Scenario: Confirm or cancel before replacing unsaved composer text
- **GIVEN** the standalone journal composer already contains unsaved text
- **WHEN** the user selects a different template from the template selector
- **THEN** the system prompts for explicit confirmation before replacing the composer content
- **AND** confirming replaces the composer content with the newly selected template's starter HTML and updates the active `templateId`
- **AND** cancelling leaves the existing unsaved composer text and previous `templateId` selection intact

#### Scenario: Adversarial trace for historical preservation and idempotent hydration
- **GIVEN** persisted storage contains historical standalone journal entries with `templateId: null`, entries with seeded template IDs (such as `cbt-thought-record`), and an entry with an unknown future `templateId`, alongside existing Mood, Work Stress, Home Stress, and Migraine entries
- **WHEN** the application hydrates from storage, edits a historical `templateId: null` entry, and exports then re-imports the JSON backup twice in sequence
- **THEN** every historical entry retains its original `createdAt`, `date`, and `templateId` without retroactive mutation, repeated backup export/import reaches an exact idempotent fixed point with zero duplicates, and all tracker score rules remain unaffected

### Requirement: Client-Side Journal Persistence and Backwards Compatibility
The system SHALL persist standalone journal entries in the authenticated user's Supabase Postgres `journal_entries` table (protected by RLS and synced via Realtime) backed by a browser `localStorage` read cache behind the storage boundary with versioned schema metadata and safe recovery from missing or corrupted payloads, preserving all existing Habit, Mood, Stress, and Migraine records without loss or retroactive mutation.

#### Scenario: Hydrate legacy localStorage payload without journal data
- **GIVEN** browser `localStorage` or a legacy backup contains existing habits, mood, stress, and migraine records from prior versions without a journal store
- **WHEN** the application loads
- **THEN** the application initializes an empty standalone journal collection without error and populates the Journal feed newest-first from existing tracker notes without mutating prior records

#### Scenario: Recover gracefully from corrupted journal storage
- **GIVEN** browser `localStorage` contains malformed JSON or invalid journal entry records
- **WHEN** the application loads journal state
- **THEN** the system initializes cleanly to an empty or sanitized journal state without crashing or affecting habit, mood, stress, or migraine records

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
