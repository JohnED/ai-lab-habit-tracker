# Proposal

## Why

Vitest and Playwright both use `*.spec.ts` / `*.test.ts` file naming. Adding an explicit `exclude` rule for the Playwright test directory (`e2e_tests/**`) in `vite.config.ts` prevents Vitest from picking up Playwright E2E specs if test discovery or project configuration changes.

## What Changes

- Update `vite.config.ts` under `test:` to add `exclude: ['node_modules', 'dist', 'e2e_tests/**']` (matching the `e2e_tests` directory configured in `playwright.config.ts`).

## Capabilities

### New Capabilities

None. This is a test-tooling configuration change with no change to application behavior (`skip_specs: true`).

### Modified Capabilities

None.

## Spec Conflicts & Superseded Behavior

None. No existing specs in `openspec/specs/` cover Vitest or Playwright test runner configuration.

## Data Compatibility & Migration Impact

None. No persisted data, `localStorage` keys, backup formats, or Supabase schemas are affected.

## Impact

- `vite.config.ts`: Explicitly excludes `node_modules`, `dist`, and `e2e_tests/**` from Vitest test discovery.
