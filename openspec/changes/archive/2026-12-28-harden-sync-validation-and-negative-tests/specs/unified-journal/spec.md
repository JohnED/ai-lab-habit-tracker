# Spec Delta

## MODIFIED Requirements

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
