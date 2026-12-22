# Design

## Context

See [proposal.md](./proposal.md) for motivation and scope. The app is a React 19 + TypeScript + Vite 6 SPA (Node 24) deploying via classic Cloudflare Pages git deploy (`npm run build`, output `dist`, `NODE_VERSION=24`, live at `https://journal.johned76.workers.dev/`) with `public/_redirects` for SPA fallback.

### Spec-to-Code Cross-Check
- `src/storage/` currently contains 5 JSON domain stores (`localStorage.ts`, `moodStorage.ts`, `migraineStorage.ts`, `stressStorage.ts`, `journalStorage.ts`) plus 2 UI preferences in `preferences.ts` (`THEME_STORAGE_KEY`, `GROUP_BY_CATEGORY_KEY`) and atomic backup/rollback in `backupStorage.ts`.
- `src/domain/types.ts` (`TrackerState`) does **not** yet include `extraTargets`, even though `openspec/specs/habit-tracking/spec.md` already contains the `Ad hoc single-day extra daily target slots` requirement (tracked by the separate in-flight `add-ad-hoc-daily-habit-times` change). This change leaves `extraTargets` implementation out of scope while keeping the SQL schema extensible (a future migration can add `habit_extra_targets`).
- `.gitignore` previously lacked `.env`, `.env.local`, and `.env.*.local` (fixed before creating `.env.local`).
- No `supabase/` folder existed prior to this change; Docker is not installed locally, so database changes use versioned migrations in `supabase/migrations/` applied directly to hosted project `wlzbdrziujqfqhjrgexq` via the Supabase CLI (always previewed with `--dry-run` before pushing).

## Goals / Non-Goals

**Goals:**
- Keep `src/domain/` completely pure and unaware of Supabase, auth tokens, or network calls.
- Isolate all Supabase client initialization, CRUD/upsert mapping, and Realtime subscriptions inside `src/storage/` and hooks (`useAuth`, domain hooks).
- Enforce Row Level Security (`user_id = auth.uid()`) on every table and column so only the authenticated owner account can access its rows.
- Support Google OAuth (single-user) with seamless redirect handling back to `https://journal.johned76.workers.dev/` and `http://localhost:5173/`.
- Provide online-first writes with a `localStorage` read cache for fast startup and graceful offline reads, plus idempotent one-click upload of existing local browser data on first sign-in.
- Enable Supabase Realtime updates across phone and desktop sessions without infinite echo loops or full-page flickers.

**Non-Goals:**
- Supabase Storage, Edge Functions, multi-user sharing, offline write queue, or PWA manifest/icons.
- Exposing any secret key (`service_role`, DB password) in client code or Git.

## Decisions

### 1. Supabase Client Configuration (Public Browser Keys Only)
- Read `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` via `import.meta.env` in `src/storage/supabaseClient.ts`.
- Keep `.env.local` gitignored; set the same two variables (plus `NODE_VERSION=24`) in Cloudflare Pages build settings.
- In unit/component tests, return a disabled/null client when env vars are absent or inject a mock repository via `src/test/helpers.ts` so `npm run check` runs cleanly with zero network access.
- **Alternatives considered:** Hardcoding URL/key in source — rejected to keep environment configuration portable and clean.

### 2. Normalized Relational Schema (Option B) & Schema Versioning
All tables live in `public`, include `user_id uuid not null default auth.uid() references auth.users(id) on delete cascade`, and enable Row Level Security with policies restricting `select`, `insert`, `update`, and `delete` to `auth.uid() = user_id`. Schema evolution is tracked via timestamped files in `supabase/migrations/`.

- `habit_categories`: `(user_id, name)` PK, `sort_order integer not null`, `created_at timestamptz`
- `habits`: `(user_id, id)` PK, `name text`, `target_per_day integer`, `weekdays integer[]`, `created_at date`, `category text null`, `note text null`, `inactive_periods jsonb null`, `target_history jsonb null`, `system_kind text null`, `sort_order integer not null`, `updated_at timestamptz`
- `habit_overrides`: `(user_id, habit_id, date)` PK (FK → `habits`), `kind text check (kind in ('skip','add'))`, `source_date date null`, `target_date date null`, `is_bonus boolean null`, `is_user_skip boolean null`, `use_shield boolean null`, `updated_at timestamptz`
- `habit_completions`: `(user_id, habit_id, date)` PK (FK → `habits`), `slots boolean[] not null default '{}'`, `updated_at timestamptz`
- `habit_shields`: `user_id` PK, `count integer not null default 0 check (count between 0 and 8)`, `protected_days jsonb not null default '{}'`, `updated_at timestamptz`
- `mood_entries`: `(user_id, id)` PK, `score smallint check (score between 1 and 10)`, `created_at timestamptz`, `date date`, `day_of_week smallint`, `hour_of_day smallint`, `note_text text null`, `note_created_at timestamptz null`, `note_updated_at timestamptz null`, `updated_at timestamptz`
- `stress_entries`: `(user_id, id)` PK, `domain text check (domain in ('work','home'))`, `score smallint check (score between 1 and 10)`, `created_at timestamptz`, `date date`, `day_of_week smallint`, `hour_of_day smallint`, `note_text text null`, `note_created_at timestamptz null`, `note_updated_at timestamptz null`, `updated_at timestamptz`
- `migraine_entries`: `(user_id, id)` PK, `date date`, `created_at timestamptz`, `updated_at timestamptz`, `status text check (status in ('no','cusp','yes'))`, `pain_score smallint null check (pain_score between 1 and 10)`, `start_time text null`, `end_date date null`, `end_time text null`, `note text null`, `end_note text null`
- `sumatriptan_entries`: `(user_id, id)` PK, `date date`, `time text`, `dose_mg smallint check (dose_mg in (50, 100))`, `created_at timestamptz`, `updated_at timestamptz`
- `journal_entries`: `(user_id, id)` PK, `content_html text not null`, `plain_text text not null`, `created_at timestamptz`, `updated_at timestamptz`, `date date`, `template_id text null`
- `user_preferences`: `user_id` PK, `theme text null check (theme in ('light','dark'))`, `group_by_category boolean not null default false`, `updated_at timestamptz`

All tables are added to the `supabase_realtime` publication so Postgres changes stream directly to connected clients (filtered by RLS).

### 3. Auth Flow (Google OAuth, Single-User)
- `supabase/config.jsonc` sets `site_url = "https://journal.johned76.workers.dev/"` and `additional_redirect_urls = ["https://journal.johned76.workers.dev/**", "http://localhost:5173/**"]`.
- Google provider is enabled via dashboard/env vars (`GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` entered directly in Supabase dashboard — never committed).
- Single-user lockdown: after the owner signs in once with Google, disable "Allow new users to sign up" in Supabase Auth dashboard so no new Google account can register, while RLS independently protects every table with `user_id = auth.uid()`.
- App renders a clean accessible sign-in screen when unauthenticated (without wiping existing `localStorage` data).

### 4. Online-First Sync, Realtime & Local Read Cache
- On sign-in:
  1. Hydrate immediately from `localStorage` cache (versioned keys unchanged) for instant first paint.
  2. Fetch authoritative rows from Supabase in parallel, map to existing `TrackerState`, `MoodState`, `StressState`, `MigraineState`, `JournalState`, and preferences, update React state, and refresh the `localStorage` cache.
  3. Subscribe to Supabase Realtime `postgres_changes` on the user's tables; debounce/coalesce incoming updates to re-hydrate affected domain slices without echoing local writes.
- On user mutation:
  - Apply pure domain transition optimistically, persist updated cache, and run targeted row upsert/delete against Supabase.
  - On network/write failure, return structured `Result.err(...)`, display a non-crashing sync status warning, and keep cached state consistent.
- **Note on local timestamps:** All `date` columns store local `YYYY-MM-DD` strings (never UTC-sliced from ISO timestamps), preserving existing domain invariants across time zones.

### 5. First-Sign-In Legacy `localStorage` Import
- When the signed-in cloud account has zero habits, mood, stress, migraine, Sumatriptan, and journal rows **and** local `localStorage` contains non-empty records, display a confirmation banner/dialog offering **Import local browser data** or **Start fresh / Dismiss**.
- On confirm, run idempotent batched `upsert`s into Supabase across all tables (preserving every original `id`, `createdAt`, `updatedAt`, `date`, `targetHistory`, `inactivePeriods`, `protectedDays`, and formatting HTML).
- Local data is never deleted automatically on failure; failures display a clear error and allow retrying.

### 6. Responsive Mobile Layout Polish
- Add mobile-first breakpoints (`@media (max-width: 640px)`) using `src/styles/tokens.css` across `DateNav`, `VisualSummary`, check-in scales (`MoodSection`, `StressSection`, `MigraineSection`, `SumatriptanSection`), `DayBoard`, `JournalSection` toolbar/tabs, and modals so touch targets and horizontal scrolling remain comfortable on phone screens.

## Risks / Trade-offs

- **RLS misconfiguration could block all reads or expose rows** → Enable RLS inside the exact same migration as `CREATE TABLE`, define explicit `using (auth.uid() = user_id)` / `with check (auth.uid() = user_id)` policies, and test with the owner account.
- **OAuth redirect mismatch on Cloudflare or localhost** → Configure exact `site_url` and `additional_redirect_urls` in Supabase Auth and Google Cloud Console, plus `public/_redirects` for SPA routing.
- **Unrestricted Google signups before lockdown** → Document the exact post-setup step to disable public signups in Supabase Auth right after the owner's first login.
- **Concurrent edits on same row (e.g., `habit_completions.slots` or `habit_shields`)** → Normalized row-level tables minimize blast radius compared to JSONB blobs; Realtime keeps desktop/phone updated promptly. Last-write-wins applies within a single row.
- **Direct hosted workflow without Docker** → Preview every SQL migration with `npx supabase db push --dry-run --remote`, confirm with the user, and keep every schema change in versioned `supabase/migrations/` files.

## Migration Plan

1. Commit existing uncommitted changes (`add-unified-journal-section`, `upgrade-ci-node-24`) before implementing (recommended, optional).
2. Install `supabase` + `@supabase/supabase-js`, run `npx supabase init`, link `wlzbdrziujqfqhjrgexq`, write migrations, preview with `--dry-run`, get user OK, push schema.
3. Configure Google OAuth in Google Cloud Console & Supabase Auth dashboard (owner enters secret directly in dashboard).
4. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `NODE_VERSION=24` in Cloudflare Pages build settings and deploy.
5. Sign in once at `https://journal.johned76.workers.dev/`, trigger one-click import of local data (or restore JSON backup), verify sync across desktop and phone, and disable public signups in Supabase Auth.
6. **Rollback:** Because existing `localStorage` data is never wiped and JSON backup remains intact, reverting the frontend restores Phase 1 local behavior immediately.
