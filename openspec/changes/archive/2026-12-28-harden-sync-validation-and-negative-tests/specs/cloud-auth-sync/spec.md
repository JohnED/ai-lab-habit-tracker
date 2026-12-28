# Spec Delta

## MODIFIED Requirements

### Requirement: Normalized Cloud Persistence and Realtime Cross-Device Sync
The system SHALL persist all user datasets and preferences in RLS-protected Supabase Postgres tables with Realtime sync and a `localStorage` read cache, serialize incremental push diffs so rapid edits and deletions never race or resurrect rows, prevent Realtime refetches from overwriting unsynced or errored local edits, and sanitize fetched cloud rows. Legacy `sumatriptan_entries` remains unused.

#### Scenario: Hydrate from cache then sync authoritative cloud state
- **GIVEN** the user is signed in and has cached data in `localStorage`
- **WHEN** the app loads or reconnects
- **THEN** the UI renders immediately from cached data and then reconciles seamlessly with authoritative rows fetched from Supabase (including `pain_medications` and `medication_intakes`), clamping Shield counts (`0..8`), filtering orphaned or system-habit `protected_days`, canonicalizing habit category casing, and validating score ranges at the repository boundary

#### Scenario: Sync updates in real time between phone and desktop
- **GIVEN** the owner has the app open on both desktop and phone
- **WHEN** the owner logs a habit check-off, mood entry, stress entry, migraine check-in, pain medication catalog change, medication intake, or journal entry on the phone
- **THEN** Supabase Realtime delivers the change and the desktop view updates automatically, recalculating rolling 30-day rebound metrics and safety flags without requiring a manual page reload

#### Scenario: Handle network or cloud write failure gracefully
- **GIVEN** the device loses connectivity or a Supabase write fails
- **WHEN** the user performs an edit
- **THEN** the system returns a structured error, displays a non-crashing sync status warning, advances `lastSynced` only for confirmed slices, and preserves cached data without crashing

#### Scenario: Serialize rapid edits and delete-then-replay without resurrecting deleted records
- **GIVEN** the user is signed in with cloud sync ready at state `T0`
- **WHEN** the user performs rapid back-to-back mutations `T0 -> T1` (adding record `X`) and `T1 -> T2` (deleting record `X`) while the `T1` network push is still in flight, or updates preferences and codeine alert settings together
- **THEN** the sync loop serializes `pushDiff(T1, T0)` before `pushDiff(T2, T1)` (and serializes shared `user_preferences` writes), ensuring `X` is deleted in Postgres after both writes settle and replay remains idempotent with zero resurrected rows or out-of-order overwrites

#### Scenario: Prevent Realtime echoes from overwriting unsynced or errored local edits
- **GIVEN** a local push is currently in flight, a prior push failed awaiting `Retry sync`, or a cloud backup `replace_user_data` retry is pending
- **WHEN** a Supabase Realtime notification arrives for any table
- **THEN** the client does not overwrite unsynced local state with stale or partially written cloud rows, preserving all local edits and historical records intact until local writes settle
