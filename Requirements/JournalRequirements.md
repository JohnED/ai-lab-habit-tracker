# Journal Requriements

> **Historical / Superseded:** The authoritative specification for this feature lives in [unified-journal/spec.md](../openspec/specs/unified-journal/spec.md). Note that cloud persistence (Supabase Postgres + RLS + Realtime) superseded the original local-only non-goal below.

#### Purpose

Defines a unified reverse-chronological Journal section at the bottom of the application page that aggregates standalone rich-formatted journal entries alongside date- and timestamped notes from Mood, Work Stress, Home Stress, and Migraine trackers, provides standalone category filter tabs, prepares an extensible template architecture, and simplifies inline tracker note displays to show only the most recent note for the selected day.

#### Requirements

##### Requirement: Bottom-of-Page Unified Journal Section (Newest First)

The system SHALL render a Journal section at the bottom of the main application page that aggregates and displays all standalone journal entries and all date- and timestamped notes recorded across the Mood, Work Stress, Home Stress, and Migraine sections in reverse chronological order (newest first). Every displayed entry SHALL show its date, timestamp, and source category badge, normalizing any legacy note missing an explicit note timestamp to its parent entry's timestamp.

###### Scenario: Display aggregated entries newest first

- **GIVEN** the user has recorded notes across Mood, Work Stress, Home Stress, and Migraine check-ins as well as standalone Journal entries at different times
- **WHEN** the user views the Journal section at the bottom of the page
- **THEN** all entries are displayed in a unified feed sorted newest first, each showing its date, time, category badge, and content

###### Scenario: Normalize legacy entries missing a standalone note timestamp

- **GIVEN** an existing tracker entry has a note without a dedicated note timestamp field
- **WHEN** the Journal feed aggregates entries
- **THEN** the system falls back deterministically to the parent check-in's creation timestamp (or local date key start-of-day if time is absent) so the entry sorts cleanly without error

###### Scenario: Empty journal state

- **GIVEN** no standalone journal entries or tracker notes exist
- **WHEN** the user views the Journal section
- **THEN** the system renders a clear, non-crashing empty state inviting the user to add a journal entry

##### Requirement: Category Filter Tabs Across Combined Journal

The system SHALL display accessible filter tabs (`role="tablist"`) along the top of the Journal section allowing the user to view either the combined stream (`All`) or each category standalone: `Journal`, `Mood`, `Work Stress`, `Home Stress`, and `Migraines`, each sorted newest first.

###### Scenario: Filter to a single standalone category tab

- **GIVEN** entries exist across multiple trackers and standalone journal entries
- **WHEN** the user selects one of the standalone tabs (`Journal`, `Mood`, `Work Stress`, `Home Stress`, or `Migraines`)
- **THEN** the feed updates to show only entries belonging to that selected category sorted newest first, while leaving all underlying persisted records intact

###### Scenario: Return to combined view

- **GIVEN** a standalone category tab is active
- **WHEN** the user selects the `All` tab
- **THEN** the feed displays all entries across all five sources sorted newest first

##### Requirement: Real-Time Timestamped Standalone Journal Entries with Rich Text & Keyboard Shortcuts

The system SHALL allow users to create, edit, and delete standalone journal entries stamped with the exact local date and time they are written (`createdAt`, plus `updatedAt` when edited), independent of which calendar date is currently selected in the habit tracker. The journal editor SHALL provide an accessible formatting toolbar and standard keyboard shortcuts supporting **bold** (`Ctrl/Cmd+B`), _italics_ (`Ctrl/Cmd+I`), <u>underline</u> (`Ctrl/Cmd+U`), numbered lists, and bulleted lists, sanitizing HTML to a strict safe-tag allowlist before persisting in `localStorage` via `src/storage/`.

###### Scenario: Create a formatted journal entry stamped at write time

- **GIVEN** the user opens the standalone journal composer (even while viewing a past or future day in the habit tracker)
- **WHEN** the user writes an entry using bold, italics, underline, numbered lists, or bullet points via the toolbar buttons or keyboard shortcuts (`Ctrl/Cmd+B`, `Ctrl/Cmd+I`, `Ctrl/Cmd+U`) and saves
- **THEN** the entry is persisted with its exact write-time date and timestamp (`createdAt`), preserves formatting across reloads, and appears at the top of the newest-first Journal feed

###### Scenario: Edit or delete an existing standalone journal entry

- **GIVEN** a standalone journal entry exists
- **WHEN** the user edits its formatted content or deletes the entry
- **THEN** the updated entry (with updated `updatedAt` timestamp, retaining original `createdAt` sort position) is saved or removed in `localStorage` and immediately reflected in the Journal feed

##### Requirement: Extensible Template Support for Journal Entries

The system SHALL structure standalone journal entries and the journal composer with an extensible template schema (including an optional `templateId` metadata field and a template selector slot defaulting to blank/freeform) so selectable journal templates can be added in future iterations without breaking existing entries or requiring data migrations.

###### Scenario: Create a freeform journal entry with template-ready schema

- **GIVEN** no custom templates are configured yet (or the default blank template is chosen)
- **WHEN** the user creates a standalone journal entry
- **THEN** the persisted record includes a nullable/default `templateId` field alongside the formatted content and timestamps so future templates integrate cleanly

##### Requirement: Inline Tracker Note Areas Show Only the Last Note of the Day

The system SHALL update the existing inline note areas within the Mood, Work Stress, Home Stress, and Migraine tracker sections so that each section displays only the most recent note taken on the selected day (while preserving all historical notes of the day in `localStorage` and displaying the full newest-first history in the bottom Journal section).

###### Scenario: Multiple notes taken in a tracker on the same day

- **GIVEN** the user logs three Mood entries with notes at 09:00, 13:00, and 18:00 on the same day
- **WHEN** the user views the inline note area in the Mood tracker section for that day
- **THEN** only the 18:00 note (the last note taken that day) is displayed inline in the Mood section
- **AND** all three notes remain persisted and visible newest-first in the bottom Journal section

###### Scenario: Day with no notes in a tracker section

- **GIVEN** a tracker has check-ins for the selected day without any notes attached
- **WHEN** the user views that tracker's inline note area
- **THEN** no previous day's note leaks into the selected day's view and the inline note area shows its empty/add-note state

##### Requirement: Storage Persistence, Backwards Compatibility, and Backup Integration

The system SHALL persist standalone journal entries via `src/storage/` with schema versioning, deterministic fallback timestamps for any legacy entries missing explicit timestamps, and safe fallbacks for missing or corrupted payloads; preserve all existing Mood, Stress, Migraine, and Habit records without loss; and include standalone journal entries in JSON backup export and restore.

###### Scenario: Hydrate legacy localStorage payload without journal data

- **GIVEN** browser `localStorage` contains existing habits, mood, stress, and migraine records from prior versions without a journal store
- **WHEN** the application loads
- **THEN** the application initializes an empty standalone journal collection without error and populates the Journal feed newest-first from existing tracker notes

###### Scenario: Export and restore JSON backup including journal entries

- **GIVEN** the user has saved standalone journal entries alongside tracker data
- **WHEN** the user exports a JSON backup and later restores that backup
- **THEN** all standalone journal entries, formatting, write timestamps, and tracker notes are restored intact

##### Non-Goals

- Do NOT introduce a backend server, database, authentication, or live external AI API calls.
- Do NOT build a library of pre-written journal templates in this change beyond the extensible template data model and selector scaffolding.
- Do NOT alter existing 15-minute score edit locks or real-time timestamp rules on Mood, Work Stress, Home Stress, or Migraine scores.
