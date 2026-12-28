# cloud-auth-sync Delta Specification

## MODIFIED Requirements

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

### Requirement: Normalized Cloud Persistence and Realtime Cross-Device Sync
The system SHALL persist habits, categories, overrides, completions, Shields, mood, stress, migraine, `pain_medications`, `medication_intakes`, journal entries, and preferences in RLS-protected Supabase Postgres tables with Realtime sync and a `localStorage` read cache. Legacy `sumatriptan_entries` remains deprecated and unused by the client.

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
