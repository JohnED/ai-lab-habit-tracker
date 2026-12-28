# stress-tracking Specification

## Purpose

Defines independent real-time Work Stress and Home Stress check-ins on a 1–10 perceived-strain scale with a 15-minute score edit lock, unrestricted entry deletion and journal-ready notes, separate daily and 30-day average trends, and heatmap-ready persistence in Supabase Postgres (`stress_entries`) with a local `localStorage` read cache (without rendering a stress heatmap UI yet).

## Requirements

### Requirement: Independent Work Stress and Home Stress 10-Point Scales
The system SHALL provide separate Work Stress and Home Stress check-in controls on an ordered 1 to 10 perceived-strain scale (from lowest strain `1` to highest strain `10`) with distinct visual indicators, labels, and accessible descriptions, allowing users to log Work Stress, Home Stress, or both independently throughout the current day.

#### Scenario: Display all 10 perceived-strain levels in ascending order for both Work Stress and Home Stress
- **WHEN** the user views the Work Stress and Home Stress check-in controls on Today
- **THEN** each tracker presents levels `1` through `10` in ascending lowest-to-highest strain order with distinct visual indicators and the following accessible labels and descriptions:
  - `1 — Calm`: Demands feel minimal, peaceful, and completely within your stride.
  - `2 — Unhurried`: Light, steady demands with plenty of breathing room.
  - `3 — Composed`: Normal everyday responsibilities handled comfortably without tension.
  - `4 — Engaged`: Noticeable workload or responsibilities, actively managed without strain.
  - `5 — Stretched`: Moderate demands requiring steady effort and attention to stay on top.
  - `6 — Pressured`: Competing demands or tight expectations creating noticeable mental tension.
  - `7 — Strained`: Heavy load pushing against your bandwidth; hard to fully switch off.
  - `8 — Taxed`: High, draining demands leaving very little margin for interruption.
  - `9 — Overloaded`: Excessive pressure exceeding comfortable capacity and causing acute strain.
  - `10 — Overwhelmed`: Maximum perceived strain; demands feel unsustainable and all-consuming.

#### Scenario: Log Work Stress independently without logging Home Stress
- **GIVEN** the user is viewing Today
- **WHEN** the user selects a Work Stress score (`1`–`10`), optionally enters a note, and submits Work Stress without selecting a Home Stress score
- **THEN** the system saves only the Work Stress entry and updates the Work Stress daily average while leaving Home Stress unchanged

#### Scenario: Log Home Stress independently without logging Work Stress
- **GIVEN** the user is viewing Today
- **WHEN** the user selects a Home Stress score (`1`–`10`), optionally enters a note, and submits Home Stress without selecting a Work Stress score
- **THEN** the system saves only the Home Stress entry and updates the Home Stress daily average while leaving Work Stress unchanged

### Requirement: Real-Time Timestamped Stress Logging Without Retrospective or Future Entries
The system SHALL allow users to record multiple timestamped Work Stress and Home Stress entries throughout the current local day by capturing the submission timestamp at check-in time (`now`), and SHALL NOT allow retrospectively adding or scheduling stress scores for past or future dates.

#### Scenario: Log multiple timestamped Work Stress and Home Stress check-ins across Today
- **GIVEN** the user is viewing Today
- **WHEN** the user submits multiple Work Stress and Home Stress check-ins at different times during the day
- **THEN** each entry is saved with its own creation timestamp, stress domain (`work` or `home`), and score (`1`–`10`) and appears in that domain's entries for Today

#### Scenario: Prevent retrospective or future-dated stress score submissions
- **WHEN** the user navigates to a past date or a future date
- **THEN** the system does not allow submitting a new Work Stress or Home Stress score for that date while still allowing review of existing entries, unrestricted note edits, and entry deletion

### Requirement: 15-Minute Stress Score Edit Lock and Unrestricted Entry Deletion
The system SHALL allow editing a Work Stress or Home Stress entry's score only within 15 minutes of its creation timestamp, SHALL lock the stress score against edits once 15 minutes have elapsed, and SHALL allow deleting any stress entry at any time.

#### Scenario: Edit a stress score within 15 minutes of creation
- **GIVEN** a Work Stress or Home Stress entry was created less than 15 minutes ago
- **WHEN** the user changes its stress score (`1`–`10`) and saves
- **THEN** the entry's score updates and that domain's daily and 30-day average trends recalculate accordingly without altering the other stress domain

#### Scenario: Lock stress score editing once 15 minutes have elapsed
- **GIVEN** a Work Stress or Home Stress entry was created 15 or more minutes ago
- **WHEN** the user views or attempts to edit that entry's stress score
- **THEN** score editing is disabled and rejected while the entry remains visible

#### Scenario: Delete a Work Stress or Home Stress entry at any time
- **GIVEN** an existing Work Stress or Home Stress entry (within or beyond 15 minutes of creation)
- **WHEN** the user deletes the entry
- **THEN** the entry is removed and that domain's daily and 30-day average trends recalculate without affecting unrelated historical entries

### Requirement: Unrestricted Notes Structured for Future Chronological Journaling
The system SHALL allow users to add, edit, or delete an optional note on any Work Stress or Home Stress entry at any time (including after the 15-minute score lock), storing note timestamps, stress domain, and score metadata in a structured format ready for a future chronological journal view.

#### Scenario: Add, edit, or delete a note after the 15-minute stress score lock
- **GIVEN** a Work Stress or Home Stress entry is older than 15 minutes so its score is locked
- **WHEN** the user adds a new note, edits an existing note, or deletes a note on that entry
- **THEN** the note change saves with updated note timestamp metadata while the stress score and entry creation timestamp remain unchanged

#### Scenario: Preserve chronological and stress-domain metadata on notes
- **GIVEN** a Work Stress or Home Stress entry has an attached note
- **WHEN** the note is created or edited
- **THEN** the persisted record retains the entry's creation timestamp, local date, stress domain (`work` or `home`), stress score, note text, and note created/updated timestamps suitable for chronological journal extraction

### Requirement: Daily Averages and Separate 30-Day Work and Home Stress Trends
The system SHALL calculate and display independent daily average scores for Work Stress and Home Stress from each day's entries, and SHALL display separate 30-day daily average overview strips for Work Stress and Home Stress within the visual trends area with neutral empty indicators on unlogged days.

#### Scenario: Calculate independent daily average Work Stress and Home Stress scores
- **GIVEN** a day has Work Stress entries with scores `4` and `8` and a single Home Stress entry with score `3`
- **WHEN** the user views that day's Work Stress and Home Stress summaries
- **THEN** Work Stress displays daily average `6.0 / 10 (2 check-ins)` and Home Stress displays daily average `3.0 / 10 (1 check-in)`, while days with no entries show an empty state without error

#### Scenario: Display separate 30-day Work Stress and Home Stress overview strips in the trends area
- **GIVEN** Work Stress and Home Stress entries exist on a subset of the last 30 days
- **WHEN** the user views the trends area
- **THEN** the system renders separate `Last 30 days work stress` and `Last 30 days home stress` interactive strips with strain-appropriate visual shading (calm for low strain, moderate for mid strain, warning/danger for high strain), neutral empty stubs on unlogged days, and date selection when clicking any day

### Requirement: Heatmap-Ready Client-Side Persistence and Backwards Compatibility
The system SHALL persist Work Stress and Home Stress entries and notes in the user's RLS-protected Supabase `stress_entries` table (Realtime-synced) with a `localStorage` read cache, schema metadata, and local timestamp fields (ISO, local date, day of week, hour) for a future heatmap, without rendering a stress heatmap or multi-page journal UI and without mutating legacy records.

#### Scenario: Store heatmap-compatible local timestamp fields on stress entry creation
- **WHEN** a Work Stress or Home Stress entry is submitted
- **THEN** the persisted record stores the stress domain (`work` or `home`), ISO-8601 creation timestamp, local `YYYY-MM-DD` date, local day of week (`0`–`6`), and local hour of day (`0`–`23`) so a future heatmap can aggregate by day of week and hour of day

#### Scenario: Preserve pre-existing persisted records and legacy backups without data loss or retroactive mutation
- **GIVEN** pre-existing browser storage or an older JSON backup contains habits, historical completions, schedule overrides, Shields, mood logs, migraine/Sumatriptan records, and preferences without any stress data
- **WHEN** the application loads or restores that pre-stress backup
- **THEN** stress state initializes cleanly to an empty versioned state without crashing, and all pre-existing historical records remain completely untouched without retroactive mutation

#### Scenario: Recover gracefully from missing or corrupted stress storage and enforce scope boundaries
- **GIVEN** browser storage has no saved stress payload or contains malformed JSON or invalid stress records
- **WHEN** the application loads and the user interacts with Work Stress and Home Stress controls
- **THEN** stress state recovers cleanly to an empty or sanitized state without affecting habits, mood, migraine, or journal data, every rendered stress form control exposes a unique `id`, descriptive `name`, and matching `<label htmlFor>`, no stress heatmap UI, multi-page journal UI, or external AI API call is rendered, and entries persist in the user's RLS-protected Supabase `stress_entries` table with a `localStorage` read cache

### Requirement: Inline Stress Note Display Shows Only the Last Note of the Selected Day
The system SHALL display only the most recent note taken on the selected day within each of the Work Stress and Home Stress inline note areas, while preserving all stress notes for the day in Supabase Postgres (with a `localStorage` read cache) and displaying the full newest-first history in the bottom Journal section.

#### Scenario: Multiple stress notes taken on the same day
- **GIVEN** the user logs three Work Stress entries with notes at 09:00, 13:00, and 18:00 on the same day
- **WHEN** the user views the inline note area in the Work Stress section for that day
- **THEN** only the 18:00 note (the last note taken that day) is displayed inline in the Work Stress section
- **AND** all three notes remain persisted and visible newest-first in the bottom Journal section

#### Scenario: Selected day has no stress notes in a domain
- **GIVEN** Home Stress has check-ins for the selected day without any notes attached (and a previous day had a Home Stress note)
- **WHEN** the user views the Home Stress inline note area for the selected day
- **THEN** no previous day's note leaks into the selected day's view and the inline note area shows its empty/add-note state
