# Proposal

## Why

Personal habit tracking breaks down when tools only support rigid once-a-day checkboxes or fixed weekday schedules that penalize real-life adjustments. This POC introduces a client-only React habit tracker that collects daily frequency targets and weekday schedules, renders every daily instance as a checkable slot, supports moving occurrences or adding bonus days, and displays progress visually in a single browser.

## What Changes

- Initialize a greenfield React + TypeScript + Vite single-page application styled with plain CSS / CSS Modules.
- Add habit management (create, edit, delete) with configurable daily frequency (`N` times per day) and recurring weekday schedules (every day or selected weekdays).
- Render a day-focused check-off board showing `N` individually checkable slots per scheduled habit, with date navigation (`Prev` / `Today` / `Next`) and clickable heatmap dates for inspection and backfilling.
- Support per-date schedule flexibility for non-daily or scheduled occurrences: moving a scheduled occurrence forward or back to an unscheduled day, and adding an extra bonus occurrence on an unscheduled day.
- Display visual progress summaries (daily completion indicator and a 12-week calendar heatmap filterable by all habits or a single habit).
- Persist all habits, per-date overrides, and daily instance completions in browser `localStorage` with no backend or sync.

## Capabilities

### New Capabilities
- `habit-tracking`: Personal habit management, multi-instance daily check-offs (`N` slots per day), recurring weekday schedules with per-date move/bonus overrides, date navigation, visual progress and heatmap display, and browser `localStorage` persistence.

### Modified Capabilities
<!-- None: greenfield project with no existing specs. -->

## Impact

- New frontend application code at the repository root (`package.json`, `vite.config.ts`, `index.html`, `src/`).
- No backend services, external APIs, or database servers; runtime state is stored solely in the user's browser `localStorage`.
- Uses React, TypeScript, Vite, and plain CSS / CSS Modules with no heavy UI component or charting frameworks.
