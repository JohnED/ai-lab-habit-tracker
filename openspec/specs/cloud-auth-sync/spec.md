# cloud-auth-sync Specification

## Purpose

Defines Google OAuth authentication (single-user access, PKCE flow), normalized Supabase Postgres persistence with Row Level Security, Realtime cross-device synchronization, online-first `localStorage` caching, one-click legacy browser data import, and responsive mobile layout polish for the Cloudflare Workers Static Assets deployment.

## Requirements

### Requirement: Single-User Google OAuth Authentication
The system SHALL authenticate users via Google OAuth through Supabase Auth, restrict all cloud data access via Row Level Security (`user_id = auth.uid()`), render an accessible sign-in view when unauthenticated without deleting local browser data, and allow signing out from any device.

#### Scenario: Unauthenticated visitor sees Google sign-in without losing local data
- **GIVEN** the user opens the app with no active session and existing `localStorage` habit records are present
- **WHEN** the application initializes
- **THEN** the system renders a sign-in view offering Google OAuth without modifying or deleting any existing `localStorage` records

#### Scenario: Authenticated owner accesses only their own cloud records
- **GIVEN** the owner signs in with Google on desktop or phone
- **WHEN** the client queries or mutates any database table
- **THEN** Row Level Security permits access solely to rows where `user_id = auth.uid()` and rejects access to any other user's rows

#### Scenario: Public signups are disabled after owner setup
- **GIVEN** the single owner account has completed initial sign-in
- **WHEN** open signups are disabled in Supabase Auth and a different Google account attempts to register
- **THEN** registration is rejected while the owner continues signing in seamlessly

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

### Requirement: Cloudflare Workers Static Assets SPA Routing, Security Headers, and Public-Only Client Config
The system SHALL serve SPA fallback routing through Cloudflare Workers Static Assets (without a conflicting `public/_redirects` rule), SHALL ship HTTP security headers (including CSP, HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy`) via `public/_headers`, and SHALL expose only public Supabase client keys (`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`) to browser code while keeping `.env*` files ignored by Git.

#### Scenario: Refreshing or returning from OAuth resolves cleanly on Cloudflare Workers Static Assets
- **GIVEN** the built SPA is deployed to Cloudflare Workers Static Assets with `public/_headers`
- **WHEN** the user refreshes any route or returns from the Google OAuth PKCE callback URL
- **THEN** Workers Static Assets serves `index.html` with HTTP `200` and security headers, and the app restores the session cleanly

#### Scenario: Browser bundle contains no secret keys
- **GIVEN** the application is built with `npm run build`
- **WHEN** environment variables are configured via `.env.local` (local) or Cloudflare Workers Static Assets settings
- **THEN** only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are read by client code and no secret keys or database passwords are committed or bundled

### Requirement: Responsive Mobile Layout for Phone Usage
The system SHALL render header navigation, daily summaries, check-in scales, habit cards, modals, and the unified Journal section responsively on narrow phone viewports without horizontal overflow or inaccessible touch targets.

#### Scenario: Phone viewport usability
- **GIVEN** the user opens the app on a mobile viewport (e.g., `375px` wide)
- **WHEN** the user signs in, checks off habits, logs mood/stress/migraine entries, or writes a journal entry
- **THEN** controls wrap or stack cleanly with readable typography and no clipped primary actions
