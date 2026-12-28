# mood-tracking Specification

## Purpose

Defines point-in-time mood check-ins across the day on a 1–10 visual scale with optional journal-ready notes, daily and 30-day average mood trends, and heatmap-ready timestamp storage persisted in Supabase Postgres (`mood_entries`) with a local `localStorage` read cache (without rendering a mood heatmap UI yet).

## Requirements

### Requirement: Curated 10-Point Low-to-High Mood Scale with Visuals
The system SHALL present mood check-ins on an ordered 1 to 10 scale (from lowest mood `1` to highest mood `10`) with distinct visual graphics or emojis and the curated mood labels (`Devastated` through `Thriving`) and descriptions accessible to the user.

#### Scenario: Display all 10 moods in ascending order with visual indicators
- **WHEN** the user opens the mood check-in control
- **THEN** the system displays moods `1` through `10` in low-to-high order with distinct visual indicators/emojis and the following exact labels and descriptions accessible:
  - `1 — Devastated`: Deeply overwhelmed, defeated, or hit hard by a setback.
  - `2 — Exhausted`: Mentally or physically worn out, running on empty.
  - `3 — Anxious`: Tense, worried, restless, or carrying low-grade stress.
  - `4 — Down`: Subdued, flat, or mildly disheartened without a sharp crisis.
  - `5 — Unsettled`: Slightly off-kilter, distracted, or waiting for momentum to click.
  - `6 — Neutral`: Even-keeled, balanced, and neither particularly down nor lifted.
  - `7 — Content`: Relaxed, settled, and comfortable with how things are going.
  - `8 — Focused`: Clear-headed, engaged, and ready to get things done.
  - `9 — Energised`: Positive, buoyed, and feeling good momentum.
  - `10 — Thriving`: Joyful, inspired, and firing on all cylinders.

### Requirement: Real-Time Timestamped Mood Logging (No Retrospective Moods)
The system SHALL allow users to record multiple timestamped mood entries at points throughout the current day, capturing the creation timestamp at submission time (`now`), and SHALL NOT allow retrospectively adding or scheduling mood scores for past or future dates.

#### Scenario: Log multiple timestamped mood entries across the day
- **WHEN** the user submits mood entries at different times during the current day
- **THEN** each entry is saved with its own creation timestamp and mood score (`1`–`10`) and appears in that day's entries

#### Scenario: Prevent retrospective mood score entry
- **WHEN** the user views a past date or future date
- **THEN** the system does not allow logging a retrospective or future-dated mood score for that date

### Requirement: 15-Minute Edit Lock on Mood Score and Unrestricted Entry Deletion
The system SHALL allow editing an entry's mood score only within 15 minutes of its creation timestamp, lock the mood score against edits after 15 minutes have elapsed, and allow deleting a mood entry at any time.

#### Scenario: Edit mood score within 15 minutes of creation
- **GIVEN** a mood entry was created less than 15 minutes ago
- **WHEN** the user changes its mood score (`1`–`10`) and saves
- **THEN** the entry's mood score updates and daily/30-day mood averages recalculate accordingly

#### Scenario: Mood score locked after 15 minutes
- **GIVEN** a mood entry was created more than 15 minutes ago
- **WHEN** the user views or attempts to edit the entry
- **THEN** editing the mood score is disabled/blocked while the entry remains visible

#### Scenario: Delete a mood entry at any time
- **GIVEN** an existing mood entry (whether within or beyond 15 minutes of creation)
- **WHEN** the user deletes the mood entry
- **THEN** the entry is removed and daily/30-day mood averages recalculate accordingly

### Requirement: Unrestricted Notes Structured for Future Chronological Journaling
The system SHALL allow a user to add, edit, or delete an optional note on a mood entry at any time (including after the 15-minute mood score edit lock), and SHALL store each note with timestamp and entry metadata in a structured format suitable for chronological journal display in a future change.

#### Scenario: Add, edit, or delete a note after the 15-minute mood score lock
- **GIVEN** a mood entry is older than 15 minutes so its mood score is locked
- **WHEN** the user adds a new note, edits an existing note, or deletes a note on that entry
- **THEN** the note change is saved with note timestamp metadata while the mood score remains unchanged

#### Scenario: Preserve chronological metadata on notes
- **WHEN** a note is created or updated on a mood entry
- **THEN** the stored record retains chronological timestamp metadata (entry timestamp and note created/updated timestamps) alongside the note text and mood reference

### Requirement: Daily Average Mood and 30-Day Trends Overview
The system SHALL calculate and display the average mood score for a day from that day's entries, and SHALL display a 30-day overview of daily average mood within the same trends area used by the habit tracker.

#### Scenario: Calculate daily average mood from multiple entries
- **GIVEN** a day has mood entries with scores `4` and `8`
- **WHEN** the user views that day's mood summary
- **THEN** the system displays the daily average mood (`6.0` / `6`) and handles days with no entries cleanly without error

#### Scenario: View 30-day mood overview in the trends area
- **WHEN** the user opens the trends area
- **THEN** the system displays a 30-day overview of daily average mood alongside/within the habit tracker trends area, showing neutral/empty states for days without mood entries

### Requirement: Heatmap-Ready Timestamp Storage and Client-Side Persistence
The system SHALL persist mood entries and notes in the authenticated user's Supabase Postgres `mood_entries` table (protected by RLS and synced via Realtime) with a browser `localStorage` read cache and graceful handling for missing or corrupted data, and SHALL store full timestamp metadata (including ISO timestamp, local date, day of week, and hour of day) on each entry to support a future day-of-week by hour-of-day mood heatmap without rendering the heatmap UI in this change.

#### Scenario: Store heatmap-compatible timestamp fields on entry creation
- **WHEN** a mood entry is created
- **THEN** the persisted record stores full timestamp metadata (including ISO timestamp, local `YYYY-MM-DD` date, day of week, and hour of day) so a future heatmap can aggregate by day of week and hour of day

#### Scenario: Recover gracefully from missing or corrupted localStorage data
- **GIVEN** browser `localStorage` has no saved mood data or contains malformed JSON or invalid mood records
- **WHEN** the application loads mood state
- **THEN** the system initializes cleanly to an empty or sanitized mood state without crashing

#### Scenario: Scope boundaries keep heatmap UI, full journaling UI, and backend out of scope
- **WHEN** the user interacts with the mood tracker
- **THEN** no day-of-week by hour-of-day mood heatmap component, multi-page journaling UI, or live external AI API call is rendered; mood entries persist in the user's RLS-protected Supabase `mood_entries` table with a `localStorage` read cache

### Requirement: Inline Mood Note Display Shows Only the Last Note of the Selected Day
The system SHALL display only the most recent note taken on the selected day within the Mood tracker section's inline note area, while preserving all mood notes for the day in Supabase Postgres (with a `localStorage` read cache) and displaying the full newest-first history in the bottom Journal section.

#### Scenario: Multiple mood notes taken on the same day
- **GIVEN** the user logs three Mood entries with notes at 09:00, 13:00, and 18:00 on the same day
- **WHEN** the user views the inline note area in the Mood tracker section for that day
- **THEN** only the 18:00 note (the last note taken that day) is displayed inline in the Mood section
- **AND** all three notes remain persisted and visible newest-first in the bottom Journal section

#### Scenario: Selected day has no mood notes
- **GIVEN** the Mood tracker has check-ins for the selected day without any notes attached (and a previous day had a mood note)
- **WHEN** the user views the Mood tracker's inline note area for the selected day
- **THEN** no previous day's note leaks into the selected day's view and the inline note area shows its empty/add-note state
