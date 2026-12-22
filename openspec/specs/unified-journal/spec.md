# unified-journal Specification

## Purpose

Defines a unified reverse-chronological Journal section at the bottom of the application page that aggregates standalone rich-formatted journal entries alongside date- and timestamped notes from Mood, Work Stress, Home Stress, and Migraine trackers, provides accessible category filter tabs, prepares an extensible template architecture, and persists standalone journal entries in Supabase Postgres (`journal_entries`) backed by a browser `localStorage` read cache.

## Requirements

### Requirement: Bottom-of-Page Unified Journal Section (Newest First)
The system SHALL render a Journal section at the bottom of the main application page that aggregates all standalone journal entries and all date- and timestamped notes from Mood, Work Stress, Home Stress, and Migraine in reverse chronological order (newest first), displaying each entry's local date, time, source category badge, and content while normalizing any legacy note missing an explicit timestamp to its parent entry's timestamp (or local start-of-day if time is absent).

#### Scenario: Display aggregated entries newest first
- **GIVEN** the user has recorded notes across Mood, Work Stress, Home Stress, and Migraine check-ins as well as standalone Journal entries at different times
- **WHEN** the user views the Journal section at the bottom of the page
- **THEN** all entries are displayed in a unified feed sorted newest first, each showing its date, time, source category badge, and content

#### Scenario: Normalize legacy entries missing a standalone note timestamp
- **GIVEN** an existing tracker entry has a note without a dedicated note timestamp field
- **WHEN** the Journal feed aggregates entries
- **THEN** the system falls back deterministically to the parent check-in's creation timestamp (or local date key start-of-day if time is absent) so the entry sorts cleanly without error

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
The system SHALL structure standalone journal entries and the journal composer with an extensible template schema (including an optional/nullable `templateId` metadata field and a template selector slot defaulting to blank/freeform) so selectable journal templates can be added in future iterations without breaking existing entries or requiring data migrations.

#### Scenario: Create a freeform journal entry with template-ready schema
- **GIVEN** no custom templates are configured yet (or the default blank/freeform template is chosen)
- **WHEN** the user creates a standalone journal entry
- **THEN** the persisted record includes a nullable/default `templateId` field alongside the formatted content and timestamps so future templates integrate cleanly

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
