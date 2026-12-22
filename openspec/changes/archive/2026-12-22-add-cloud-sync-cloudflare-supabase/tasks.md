# Tasks

## 1. Hosting, Secret Hygiene & Supabase Project Setup

- [x] 1.1 Update `.gitignore` to ignore `.env`, `.env.local`, `.env.*.local`, and `supabase/.temp`, and create `public/_redirects` (`/* /index.html 200`) for Cloudflare Pages SPA routing; verify files exist and `.env.local` is ignored by `git check-ignore`.
- [x] 1.2 Update `openspec/config.yaml` for Phase 2 (Cloudflare Pages + Supabase Auth/Postgres/Realtime + RLS + SQL migrations).
- [x] 1.3 Install `supabase` (devDependency) and `@supabase/supabase-js`, run `npx supabase init`, configure `supabase/config.jsonc` (`site_url = "https://journal.johned76.workers.dev/"` and redirect URLs for production + `http://localhost:5173/**`), and create `.env.local` with only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (no secrets).
- [x] 1.4 Owner runs `npx supabase login` in their own terminal, then link the project with `npx supabase link --project-ref wlzbdrziujqfqhjrgexq`.

## 2. Database Schema & RLS Migrations (Option B — Normalized Tables)

- [x] 2.1 Create versioned migration via `npx supabase migration new initial_cloud_schema` defining normalized tables (`habit_categories`, `habits`, `habit_overrides`, `habit_completions`, `habit_shields`, `mood_entries`, `stress_entries`, `migraine_entries`, `sumatriptan_entries`, `journal_entries`, `user_preferences`), RLS policies (`auth.uid() = user_id`), and `supabase_realtime` publication entries; review SQL for safety.
- [x] 2.2 Run `supabase/migrations/20261222114702_initial_cloud_schema.sql` manually in the Supabase SQL Editor (skip throwaway `todos` table).

## 3. Supabase Client, Repository Layer & Auth Hook

- [x] 3.1 Add `src/storage/supabaseClient.ts` reading only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, plus normalized repository/sync helpers in `src/storage/cloudRepository.ts` (mapping between relational rows and existing domain states, returning `Result<T>`).
- [x] 3.2 Add `src/hooks/useAuth.ts` supporting Google OAuth sign-in, session restoration, and sign-out, with mocked test helpers in `src/test/helpers.ts`; verify unit tests pass without live network calls.
- [x] 3.3 Implement idempotent one-click legacy `localStorage` import in `src/storage/legacyImport.ts` and test hydration/migration against realistic legacy, partial, and malformed payloads reusing `src/test/helpers.ts`.

## 4. Hook Sync, Realtime & UI Integration

- [x] 4.1 Wire online-first Supabase sync + Realtime subscriptions + `localStorage` read cache into `useCloudSync` alongside existing tracker, preference, and backup hooks; verify existing and new hook tests pass.
- [x] 4.2 Add accessible Google sign-in view, sync status/sign-out header controls, and first-sign-in local data import confirmation prompt in `src/components/AuthGate.tsx` and `src/App.tsx`; verify component and `App.test.tsx` tests pass.
- [x] 4.3 Apply responsive mobile CSS polish (`@media (max-width: 640px)`) using `src/styles/tokens.css` across `App.module.css`, `DateNav.module.css`, `JournalSection.module.css`, and `AuthGate.module.css`.

## 5. Verification & Rollout

- [x] 5.1 Configure Google OAuth provider in Google Cloud Console & Supabase Auth dashboard (owner enters Client ID/Secret directly in Supabase dashboard — never in chat), set `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `NODE_VERSION=24` in Cloudflare Pages, deploy, verify live read/write + Realtime sync against the real schema on desktop & phone, and disable public signups in Supabase Auth after owner sign-in.
- [x] 5.2 Run `openspec validate "add-cloud-sync-cloudflare-supabase" --strict` and confirm zero errors, zero warnings, and no contradictory requirements remain in the delta specs.
- [x] 5.3 Run `npm run check` (`lint`, `format:check`, `typecheck`, `test`, `build`) and confirm all checks pass cleanly.
