# cloud-auth-sync Delta Specification

## MODIFIED Requirements

### Requirement: Normalized Cloud Persistence and Realtime Cross-Device Sync
The system SHALL persist habits, categories, overrides, completions, Shields, mood, stress, migraine, pain medications (`pain_medications`), medication intakes (`medication_intakes`), journal entries, and preferences (including codeine-alert settings) in RLS-protected Supabase Postgres tables, subscribe to Supabase Realtime for cross-device sync, and maintain a browser `localStorage` read cache.

#### Scenario: Hydrate from cache then sync authoritative cloud state
- **GIVEN** the user is signed in and has cached data in `localStorage`
- **WHEN** the app loads or reconnects
- **THEN** the UI renders immediately from cached data and then reconciles seamlessly with authoritative rows fetched from Supabase including `pain_medications` and `medication_intakes`

#### Scenario: Sync updates in real time between phone and desktop
- **GIVEN** the owner has the app open on both desktop and phone
- **WHEN** the owner logs a habit check-off, mood entry, stress entry, migraine check-in, pain medication catalog change, medication intake, or journal entry on the phone
- **THEN** Supabase Realtime delivers the change and the desktop view updates automatically, recalculating rolling 30-day rebound metrics and safety flags without requiring a manual page reload

#### Scenario: Handle network or cloud write failure gracefully
- **GIVEN** the device loses connectivity or a Supabase write fails
- **WHEN** the user performs an edit
- **THEN** the system returns a structured error, displays a non-crashing sync status warning, and preserves cached data without crashing

### Requirement: Idempotent One-Click Legacy Browser Data Import
The system SHALL detect when an authenticated account has no cloud records while legacy `localStorage` data exists (including v1 Sumatriptan-only or v2 generalized pain medication records), offer a confirmation-gated one-click upload that migrates and uploads all historical records losslessly and idempotently, and leave local data untouched if dismissed or if upload fails.

#### Scenario: Offer import on first sign-in to an empty cloud account
- **GIVEN** the user signs in for the first time with an empty cloud database and existing local habit, mood, stress, migraine, pain medication, or journal records in `localStorage`
- **WHEN** the app finishes initial cloud fetch
- **THEN** the app displays a confirmation prompt offering to import local browser data or start fresh

#### Scenario: Idempotent import preserves timestamps and history
- **GIVEN** the user confirms importing local browser data containing v1 Sumatriptan records or v2 pain medication catalog and intake records
- **WHEN** the import migrates and upserts records into Supabase (once or repeatedly on retry)
- **THEN** every habit, target history, completion count, override, Shield, timestamped mood/stress/migraine entry, pain medication catalog item, migrated or generalized medication intake, formatted journal entry, and preference is preserved identically with zero duplicates

#### Scenario: Dismiss or failed import preserves local data
- **GIVEN** the import prompt is shown and the user dismisses it or a network error occurs during upload
- **WHEN** the action completes
- **THEN** all local browser records remain intact and the app remains usable
