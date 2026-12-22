# Repository Rules

## Code Reviews

- Save every code review report in the `Code Review/` folder at the repository root.
- Include a UTC date and time stamp in the filename (`Code Review/code-review-YYYY-MM-DD_HH-MM-SSZ.md`) and a `**Date:** YYYY-MM-DD HH:MM:SS UTC` header inside the document.
- Use repository-relative Markdown links (`../src/...`) so links resolve in both GitHub and local editors.
- Verify all relative links resolve and scan `dist/` for unintended secret key patterns (without printing secret values) before committing.
- Commit saved code reviews to Git.

## Coding Standards

- **Domain purity (`src/domain/`):** Keep domain logic side-effect free in focused modules (`types.ts`, `guards.ts`, `dates.ts`, `categories.ts`, `schedule.ts`, `lifecycle.ts`, `summary.ts`, `streaks.ts`, `mood.ts`, `moodHabit.ts`, `stress.ts`, `migraine.ts`, `migraineHabit.ts`, `journal.ts`, `backup.ts`) re-exported through `src/domain/habits.ts`. Reuse `isRecord`, `isValidIsoTimestamp` (`guards.ts`), and `extractDateFromKey` (`dates.ts`) instead of re-declaring local copies. Use local `YYYY-MM-DD` dates (`isDateKey`, `formatLocalDate`, `parseLocalDate`) — never UTC ISO slicing.
- **Unified error contract:** Use `Result<T>` (`ok()` / `err()`) and `StateResult<T>` for fallible domain and hook operations. Keep validation rules and error messages in `src/domain/` and call them from UI/storage layers rather than duplicating them.
- **Storage & hooks (`src/storage/`, `src/hooks/`):** Route all `localStorage` and Supabase access through `src/storage/` (never directly in components). Keep `setState` updaters pure — persist side effects in `useEffect`. Keep tracker hook actions referentially stable via `stateRef`. Validate `version === 1` and date suffixes on all storage loaders.
- **Cloud sync & database (`src/storage/cloudRepository.ts`, `src/hooks/useCloudSync.ts`, `supabase/`):**
  - Paginate all PostgREST table reads with deterministic primary-key `.order(...).range(from, to)` (`CLOUD_FETCH_PAGE_SIZE = 500`) to avoid silent `max_rows = 1000` truncation.
  - Batch composite-key deletes by date and use the transactional `replace_user_data` RPC for atomic backup restores.
  - Advance `lastSyncedRef` only for slices confirmed saved by Supabase, return the normalized dataset synchronously from `onHydrate`, and never push stale pre-hydrate props over freshly hydrated/imported cloud state.
  - When changing persisted shapes, update all four layers together: `src/domain/` → `src/storage/localStorage.ts` & `src/domain/backup.ts` → a new migration in `supabase/migrations/` (RLS `(select auth.uid()) = user_id`, explicit `anon` revoke, `set_updated_at` trigger, `CHECK`/length/JSONB-size constraints, `supabase_realtime`) → `cloudRepository.ts`.
- **Web & Auth security:**
  - Never write regex-based HTML sanitizers — parse via inert `DOMParser` and rebuild allowlisted nodes with zero attributes, and re-sanitize at DOM sinks.
  - Keep `flowType: 'pkce'` in `src/storage/supabaseClient.ts`, keep `supabase/config.jsonc` single-user (`enable_signup: false`, `email.enabled: false`), and expose only `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` to client code.
  - Maintain HTTP security headers (CSP, HSTS, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) in `public/_headers`. Do **not** add `public/_redirects` — it conflicts with Cloudflare Workers Static Assets SPA routing.
- **Naming consistency:** Keep action verb stems aligned across domain, hook, and props (`rescheduleOccurrence`/`onReschedule`, `reorderHabit`/`onReorder`, `addBonusOccurrence`/`onAddBonus`, `removeAddedOccurrence`/`onRemoveBonus`, `toggleHabitSlot`/`onToggleSlot`).
- **Styling & Accessibility (`src/styles/`, `src/components/`):** Use only defined CSS custom properties from `src/styles/tokens.css` and compose primitives from `src/styles/shared.module.css` (`.btn*`, `.btnDangerGhost`, `.badge*`, `.badgeDanger`) via `composes:`. Avoid hard-coded colors or ad-hoc `font-size` literals. Maintain WCAG AA contrast (`>= 4.5:1` for normal text, incl. `--text-muted`), `>= 24px` mobile touch targets (scroll strips horizontally when needed), `useDialogFocus` on modals, and roving `tabIndex` + arrow-key navigation on multi-cell grids/strips and `role="tablist"`.
- **Spec alignment:** Do not merge delta requirements into `openspec/specs/` before code and SQL migrations are implemented. Update `openspec/config.yaml` and affected baseline specs together when persistence or hosting architecture changes, and keep unit tests for `src/hooks/` and `src/storage/` alongside their modules (mocking Supabase cleanly without live network calls).
- **Verification gate:** Run `npm run check` (`lint`, `format:check`, `typecheck`, `test`, `build`) before considering any change complete, plus `openspec validate --all --strict` whenever `openspec/` files are modified.
