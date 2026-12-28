# Repository Rules

## Responses

- Respond in ISO 24495-1:2023 plain language.

## Enforced Automatically

Do not restate these rules in prose — enforced by `eslint.config.js`, `src/architecture.test.ts`, `src/dataIntegrity.test.ts`, and `readonly` snapshot types (`npm run check`):

- Pure `src/domain/`, full re-export via `src/domain/habits.ts`, and deduplicated helpers (`isRecord`, `isValidIsoTimestamp`, `extractDateFromKey`).
- No UTC `toISOString().slice(...)`; no direct `localStorage`/`sessionStorage` outside `src/storage/` or Supabase imports in `src/components/`.
- Defined CSS tokens only (no hard-coded hex colors or ad-hoc `font-size` literals outside `tokens.css` / mobile `global.css`).
- No `public/_redirects`, required security headers in `public/_headers`, `flowType: 'pkce'`, single-user auth (`enable_signup: false`, `email.enabled: false`), and approved `import.meta.env` keys only.
- Replay idempotency, post-edit historical preservation, domain-to-SQL `CHECK` bounds, idempotent SQL migrations (RLS, `anon` revoke, `set_updated_at`, `supabase_realtime`, `replace_user_data`), and strict `openspec/config.yaml` + `openspec/specs/` format.

## Rules Not Enforceable by Lints/Tests

- **Error contract & naming:** Use `Result<T>` / `StateResult<T>` for fallible domain/hook operations, keep validation messages in `src/domain/`, and align verb stems across domain, hook, and props (`reschedule*`, `reorder*`, `addBonus*`/`removeBonus*`, `toggleSlot*`).
- **Cloud sync & migrations:** Paginate PostgREST reads deterministically (`.order(...).range(from, to)`, `CLOUD_FETCH_PAGE_SIZE = 500`). Batch composite-key deletes by date and use `replace_user_data` for atomic restores. Advance `lastSynced` only for confirmed slices.
  - When changing persisted shapes, update all four layers together: `src/domain/` → `localStorage.ts` & `backup.ts` → a new migration in `supabase/migrations/` → `cloudRepository.ts`.
  - Invoke the local Supabase CLI via `npx supabase`. Always ask for explicit confirmation before running `npx supabase db push --remote --yes` against production (`journal` / `wlzbdrziujqfqhjrgexq`).
- **State machines & OpenSpec:** Model multi-phase async/UI lifecycles and variant records as discriminated unions with exhaustive `switch` checks; keep wire formats unchanged via boundary codecs (`parse*` / `serialize*`) and mark behavior-preserving OpenSpec refactors `skip_specs: true`.
- **Security & accessibility:** Never write regex HTML sanitizers (use inert `DOMParser` allowlist rebuilding and re-sanitize at DOM sinks). Maintain WCAG AA contrast (`>= 4.5:1`), `>= 24px` mobile touch targets, `useDialogFocus` on modals, and roving `tabIndex` + arrow-key nav on grids/strips and `role="tablist"`.
- **Code reviews:** Save reports to `Code Review/code-review-YYYY-MM-DD_HH-MM-SSZ.md` with a `**Date:** YYYY-MM-DD HH:MM:SS UTC` header, repo-relative links (`../src/...`), scan `dist/` for secret patterns without printing values, and commit the report.
- **Verification & pushes:** Run `npm run check` (plus `openspec validate --all --strict` when `openspec/` changes). For parallel disjoint OpenSpec changes, have subagents run only focused Vitest tests; run `npm run format`, `openspec validate --all --strict`, and `npm run check` once in the parent. Always state whether commits are local-only or pushed to `origin/master` (Cloudflare builds trigger on push).
