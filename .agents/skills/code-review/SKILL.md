---
name: code-review
description: >-
  Runs a standardized Habit Tracker code review covering spec/code alignment,
  static design-token and helper audits, WCAG contrast checks, security/XSS and
  Supabase RLS/sync checks, test gaps, and saves the timestamped report to
  Code Review/. Use when the user asks for a code review or updated audit.
---

# Habit Tracker Code Review Runbook

1. Capture UTC timestamps: `date -u +"%Y-%m-%d_%H-%M-%SZ"` and `date -u +"%Y-%m-%d %H:%M:%S UTC"`.
2. Check repository state (`git status --short`, `git log -n 15 --oneline`) and verify `.env*` and `supabase/.temp` are gitignored and absent from Git history.
3. Run static audits across `src/`:
   - Hard-coded colors and `font-size` literals outside `src/styles/tokens.css`.
   - Undefined CSS custom properties (`var(--...)` not present in `tokens.css`).
   - Direct `localStorage` calls outside `src/storage/`, UTC `toISOString().slice(0, 10)`, `as any`, `console.*`, `dangerouslySetInnerHTML`/`innerHTML`/`execCommand`.
   - Duplicate helpers (`isRecord`, `isValidIso*`, `extractDate*`) and source files missing sibling tests.
4. Calculate WCAG 2.1 contrast ratios for light and dark token pairs in `src/styles/tokens.css` (flag `< 4.5:1`).
5. Review `openspec/specs/` vs. `openspec/changes/`, `openspec/config.yaml`, `supabase/config.jsonc`, and `supabase/migrations/` for spec drift, auth/signup drift, RLS/grants, CHECK/size constraints, `updated_at` triggers, and unpaginated queries.
6. Run `openspec validate --all --strict` and `npm run check`.
7. Scan built `dist/assets/*.js` with boolean regexes for `sb_secret_[A-Za-z0-9_-]{10,}`, `SUPABASE_SERVICE`, `eyJ...` JWTs, and Postgres URIs (never print secret values).
8. Write `Code Review/code-review-<UTC_STAMP>.md` using repository-relative links (`../src/...`), verify zero broken relative links, and commit only the new report file to Git.
