# Proposal

## Why

All habit, mood, stress, migraine, Sumatriptan, journal, and preference data currently lives only in one browser's `localStorage`, so it cannot be accessed or kept in sync across desktop and phone. Hosting the SPA on Cloudflare Pages (`https://journal.johned76.workers.dev/`) and moving primary persistence to Supabase (Google OAuth, normalized Postgres tables with Row Level Security, and Realtime sync) unlocks secure multi-device access while preserving fast local reads, lossless migration, and JSON backup/restore.

## What Changes

- **Cloudflare Pages SPA routing & secret hygiene:** Add `public/_redirects` (`/* /index.html 200`) for classic Cloudflare Pages git deploys (`npm run build`, output `dist`, `NODE_VERSION=24`) and ignore `.env`, `.env.local`, `.env.*.local`, and `supabase/.temp` in `.gitignore`.
- **Supabase Auth (Google OAuth, single-user):** Add Google OAuth sign-in via Supabase Auth with `user_id = auth.uid()` Row Level Security (RLS) on every table. Public signups are disabled in Supabase Auth after the owner's initial sign-in so only the single owner account can access the database.
- **Normalized Postgres schema (Option B) + Realtime sync:** Add versioned SQL migrations in `supabase/migrations/` creating normalized, RLS-protected, Realtime-enabled tables for `habit_categories`, `habits`, `habit_overrides`, `habit_completions`, `habit_shields`, `mood_entries`, `stress_entries`, `migraine_entries`, `sumatriptan_entries`, `journal_entries`, and `user_preferences`.
- **Online-first persistence with `localStorage` read cache:** Route Supabase reads/writes and Realtime subscriptions through a new repository/sync boundary in `src/storage/` and hooks (`useAuth`, domain hooks), keeping browser `localStorage` as a fast read cache and offline fallback.
- **One-click legacy `localStorage` migration:** On first sign-in to an empty cloud account when existing browser `localStorage` data is present, offer a confirmation-gated one-click upload that imports all existing records losslessly and idempotently without mutating or wiping local data until confirmed and succeeded.
- **JSON backup & restore across cloud + cache:** Keep `BackupModal` export/validation/import/restore working across the cloud store and local cache with overwrite confirmation and rollback safety.
- **Responsive mobile CSS polish:** Ensure header navigation, check-in forms, day board cards, modals, and the unified Journal section are comfortable to use on phone-sized viewports using existing CSS tokens (no PWA manifest/icons in this change).
- **Retire conflicting local-only spec language:** Update `openspec/config.yaml` and existing specs that previously prohibited backends/auth/cloud sync or required `localStorage`-only persistence.

### Non-Goals

- No Supabase Storage (file/image attachments) or Edge Functions (deferred to a future phase).
- No multi-user sharing, teams, or public signup flows beyond RLS isolation (`user_id = auth.uid()`).
- No full offline write-queue / CRDT sync engine yet (online-first writes with `localStorage` read cache).
- No PWA web app manifest, service worker, or install icons yet.
- No backend custom server or secret keys shipped to the browser (only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`).
- No throwaway `todos` verification table (verify connectivity directly against the real schema).

## Capabilities

### New Capabilities
- `cloud-auth-sync`: Google OAuth authentication (single-user access), normalized Supabase Postgres persistence with RLS, Realtime cross-device synchronization, online-first `localStorage` read caching, one-click legacy browser data import, and responsive mobile layout polish for Cloudflare Pages hosting.

### Modified Capabilities
- `data-backup-restore`: Retire the strict client-side-only / no-backend / no-cloud-sync clause; support exporting and restoring the user's cloud-synced dataset alongside the local cache.
- `habit-tracking`: Update `Single-browser persistence` and `localStorage`-specific statements to reflect cloud-synced persistence with local read caching while keeping all habit, target, override, completion, streak, and Shield rules intact.
- `habit-categories`: Update persistence wording to cloud-synced storage with local read caching and legacy compatibility.
- `habit-lifecycle`: Update persistence wording to cloud-synced storage with local read caching.
- `habit-card-reordering`: Update persistence wording to cloud-synced storage with local read caching.
- `habit-card-category-and-grouping`: Update preference persistence wording to cloud-synced storage with local read caching.
- `habit-notes`: Update note persistence wording to cloud-synced storage with local read caching.
- `mood-tracking`: Retire the no-backend/no-auth scope-boundary clause and update persistence wording to cloud-synced storage with local read caching (preserving 15-minute lock, heatmap-ready timestamps, and no mood heatmap UI yet).
- `stress-tracking`: Retire the no-backend/no-auth scope-boundary clause and update persistence wording to cloud-synced storage with local read caching (preserving 15-minute lock, heatmap-ready timestamps, and no stress heatmap UI yet).
- `migraine-tracking`: Update persistence wording from client-side-only `localStorage` to cloud-synced storage with local read caching.
- `unified-journal`: Retire the no-backend/no-auth clause and update persistence wording to cloud-synced storage with local read caching.
- `theme-mode`: Update preference persistence wording to sync theme choice per account with `localStorage` cache fallback.
- `form-accessibility`: Update `localStorage` phrasing in existing-record preservation scenarios to cover persisted cloud + cached records and require accessible `id`/`name`/`<label>` on auth controls.

## Spec Conflicts & Superseded Behavior

- **Hard conflicts (explicitly forbade backend, auth, or cloud sync):**
  - `data-backup-restore`: Purpose, `Overwrite Confirmation, Atomic Restore, and Accessible Client-Side Controls`, and its client-side-only scenario.
  - `mood-tracking`: Purpose and `Scope boundaries keep heatmap UI, full journaling UI, and backend out of scope`.
  - `stress-tracking`: Purpose and `Recover gracefully from missing or corrupted stress storage and enforce scope boundaries`.
  - `unified-journal`: `Client-Side Journal Persistence and Backwards Compatibility`.
- **Soft conflicts (assumed `localStorage`-only / single-browser persistence):**
  - `habit-tracking` (`Single-browser persistence`, plus `localStorage` references in future planning, Shields, and skip scenarios), `habit-categories`, `habit-lifecycle`, `habit-card-reordering`, `habit-card-category-and-grouping`, `habit-notes`, `migraine-tracking`, `theme-mode`, and `form-accessibility`.
- **Out-of-scope baseline note:** Existing `habit-tracking/spec.md` already contains `Ad hoc single-day extra daily target slots` (from the in-flight `add-ad-hoc-daily-habit-times` change), though `extraTargets` is not yet implemented in `src/domain/types.ts`. This design reserves an optional `habit_extra_targets` column/table design note without silently implementing that separate feature.

## Data Compatibility & Migration Impact

- **Zero data loss for existing local users:** Existing `localStorage` keys (`habit-tracker:v1`, `habit-tracker:mood:v1`, `habit-tracker:migraine:v1`, `habit-tracker:stress:v1`, `habit-tracker:journal:v1`, `habit-tracker:theme`, `habit-tracker:group-by-category`) remain readable as the local cache and migration source.
- **Deterministic idempotent upload on first sign-in:** Importing local browser data uses deterministic primary keys (`(user_id, id)` or composite `(user_id, habit_id, date)`) with `upsert` semantics so retrying or re-importing never duplicates rows or retroactively mutates historical timestamps, targets, completions, overrides, Shields, or notes.
- **JSON backup compatibility:** `HabitTrackerBackupV1` (`schemaVersion: 1`) remains unchanged as the portable backup/export format, so older backups import cleanly into Supabase.

## Impact

- **Hosting & Repo config:** `.gitignore`, `public/_redirects`, `openspec/config.yaml`, `.env.local` (gitignored, public values only), `supabase/config.jsonc`, `supabase/migrations/*.sql`.
- **Dependencies:** `supabase` (devDependency), `@supabase/supabase-js` (dependency).
- **Storage & Auth (`src/storage/`, `src/hooks/`):** New `supabaseClient.ts`, normalized repository/sync modules, `useAuth.ts`, and cloud-aware integration in existing tracker/preference/backup hooks (keeping `localStorage` read cache intact).
- **UI (`src/components/`, `src/App.tsx`, CSS Modules):** Auth gate / Google sign-in view, sync status & sign-out controls, first-sign-in local data import prompt, and responsive mobile CSS refinements.
- **Tests:** Mocked Supabase client/repository helpers in `src/test/helpers.ts` so `npm run check` remains fast, deterministic, and network-free.
