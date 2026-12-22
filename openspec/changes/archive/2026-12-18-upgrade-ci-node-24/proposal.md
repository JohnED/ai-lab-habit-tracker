# Proposal

## Why

GitHub Actions CI (`.github/workflows/ci.yml`) is currently pinned to Node.js 22 while local development already runs Node.js 24 (`v24.12.0`). Standardizing CI and repository version metadata on Node.js 24 keeps local and CI environments aligned and avoids version drift.

## What Changes

- Update `.github/workflows/ci.yml` to run on `node-version: 24`.
- Add `"engines": { "node": ">=24" }` to `package.json` to document the supported Node.js version for build/test/lint tooling.
- Add a `.nvmrc` file pinned to `24` so Node version managers automatically select Node 24.

### Non-Goals

- No application runtime, UI, domain, or persistence changes (the app is a browser-only SPA; Node.js is used only for build, test, and lint tooling).
- No dependency upgrades unless required for Node 24 compatibility (all current dependencies already pass `npm run check` on Node `v24.12.0`).

## Capabilities

### New Capabilities
<!-- None: pure tooling/CI version alignment (skip_specs: true). -->

### Modified Capabilities
<!-- None: no spec-level application behavior changes. -->

## Spec Conflicts & Superseded Behavior

- None. No capability specs in `openspec/specs/` are affected.

## Data Compatibility & Migration Impact

- None. Browser `localStorage` schemas, persisted records, and JSON backups are completely unaffected.

## Impact

- `.github/workflows/ci.yml`
- `package.json`
- `.nvmrc`
