# Proposal

## Why

The generated `playwright.config.ts` targets three browser engines (Chromium, Firefox, WebKit), does not start the Vite dev server automatically, and does not capture failure screenshots. Updating it to run only Chromium projects (desktop and mobile), auto-start `npm run dev`, and capture screenshots on failure saves Chromebook RAM and disk while making local E2E runs self-contained and easier to debug.

## What Changes

- Update `playwright.config.ts` to:
  - Keep `testDir: './e2e_tests'` (matching the directory created during Playwright init).
  - Set `fullyParallel: true` and `retries: 0`.
  - Configure `use` with `baseURL: 'http://localhost:5173'`, `screenshot: 'only-on-failure'`, and `trace: 'on-first-retry'`.
  - Replace the default browser projects (`chromium`, `firefox`, `webkit`) with Chromium-only projects: `chromium` (`Desktop Chrome`) and `mobile-chrome` (`Pixel 5`).
  - Enable `webServer` to run `npm run dev` at `http://localhost:5173` with `reuseExistingServer: !process.env.CI`.

## Capabilities

### New Capabilities

None. This is a test-tooling configuration change with no change to application behavior (`skip_specs: true`).

### Modified Capabilities

None.

## Spec Conflicts & Superseded Behavior

None. No existing specs in `openspec/specs/` cover Playwright or E2E test runner configuration.

## Data Compatibility & Migration Impact

None. No persisted data, `localStorage` keys, backup formats, or Supabase schemas are affected.

## Impact

- `playwright.config.ts`: Replaced with the Chromium-only, Vite-backed configuration.
- Local E2E test runs: `npx playwright test` will automatically start or reuse the Vite dev server on `http://localhost:5173` and run against desktop and mobile Chromium viewports.
