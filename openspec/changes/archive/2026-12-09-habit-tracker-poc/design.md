# Design

## Context

This is a greenfield frontend repository with no existing application code. See `proposal.md` for motivation and scope, and `specs/habit-tracking/spec.md` for observable behavioral requirements.

## Goals / Non-Goals

**Goals:**
- Keep the POC fast to set up and iterate on with minimal dependencies (`vite`, `react`, `react-dom`, `typescript`, plus unit-test tooling).
- Model recurring weekday schedules, multi-instance daily targets, and per-date move/bonus overrides cleanly in deterministic pure functions so UI rendering and heatmap math stay easy to verify.
- Keep all styling self-contained using plain CSS / CSS Modules and custom SVG/CSS Grid visuals.

**Non-Goals:**
- Multi-device sync, authentication, backend APIs, or server-side databases.
- Historical schedule versioning (editing a habit's `targetPerDay` or `weekdays` applies cleanly going forward and against current schedule lookup from `createdAt`, rather than snapshotting past schedules).
- Stacking multiple occurrences of the same habit onto an already-scheduled day.

## Decisions

### 1. Tooling and Styling: Vite + React + TypeScript + CSS Modules
- **Choice**: Scaffold with Vite (`react-ts` template) and style components using CSS Modules (`*.module.css`) with shared CSS custom properties in `src/styles/tokens.css`.
- **Rationale**: Zero runtime CSS-in-JS or component library overhead, scoped styles without class collisions, and full control over the signature visuals (checkable slot pills, SVG progress ring, and 12-week heatmap grid).
- **Alternatives considered**:
  - *Material UI (`@mui/material`)*: Rejected as overkill; MUI does not provide a habit heatmap or multi-instance slot components, so custom CSS/SVG is required regardless.
  - *Tailwind CSS*: Rejected per preference for plain CSS / CSS Modules with zero extra build plugins.

### 2. Local Date Keys and `localStorage` Schema
- **Choice**: Use local calendar date strings (`YYYY-MM-DD`, computed from local year/month/day rather than UTC ISO slicing) as keys, stored under a single versioned `localStorage` key (e.g., `habit-tracker:v1`).
- **Rationale**: `new Date().toISOString().slice(0, 10)` shifts dates near midnight in non-UTC timezones; local `YYYY-MM-DD` prevents off-by-one-day bugs when checking off Today. A single versioned JSON payload makes load/save atomic and straightforward to migrate later.
- **Data shape**:
  - `habits`: array of `{ id, name, targetPerDay, weekdays: number[] (0-6), createdAt: YYYY-MM-DD }`
  - `overrides`: map keyed by `${habitId}:${date}` -> `'skip' | 'add'` (and optional `sourceDate` / `targetDate` metadata for clarity when moving)
  - `completions`: map keyed by `${habitId}:${date}` -> `boolean[]` (length `targetPerDay`, or clamped/padded when `targetPerDay` is edited)
- **Alternatives considered**:
  - *Store only an integer completion count*: Storing `boolean[]` lets the user toggle specific visual slots cleanly (and later label or animate individual slots if desired) while still deriving `completedCount` trivially.

### 3. Schedule Resolution & Move/Bonus Overrides
- **Choice**: Resolve whether a habit is active on date `D` via a single pure helper `isHabitScheduledOnDate(habit, date, overrides)`:
  1. If an override exists for `(habit.id, D)`: `'add'` -> scheduled (even if `D < createdAt`? Only allow overrides on `D >= createdAt` or allow moving within valid dates, and `'skip'` -> not scheduled). Actually: allow `'add'` to schedule `D` (marked as bonus/moved), and `'skip'` to exclude `D`.
  2. Else: scheduled if `D >= habit.createdAt` and `habit.weekdays.includes(dayOfWeek(D))`.
- **Moving forward/backward**:
  - Moving from scheduled `sourceDate` to unscheduled `targetDate` writes `overrides[habitId:sourceDate] = 'skip'` and `overrides[habitId:targetDate] = 'add'`, and moves any existing completions on `sourceDate` only if desired (or starts fresh / transfers `completedCount`? Resetting or moving checked state? Actually: if moving an uncompleted/partially completed occurrence, transferring existing `completions[habitId:sourceDate]` to `targetDate` and clearing `sourceDate` preserves progress if someone moves a partially completed day, and is trivial when empty).
  - Restrict target date picker to dates where `isHabitScheduledOnDate` is currently `false` (and `<= today`), preventing double-stacking.
- **Alternatives considered**:
  - *Weekly quota pool (`3x/week` floating counter)*: Rejected because the user selected fixed weekdays + explicit per-date move/bonus overrides.

### 4. Visual Summary & 12-Week Heatmap Architecture
- **Choice**: Render a custom SVG progress ring for the selected day (`completedInstances / totalScheduledInstances`) and an 84-day (12 weeks x 7 days) CSS Grid heatmap with a habit filter dropdown (`All Habits` or specific habit ID).
- **Color buckets**:
  - Neutral (`--cell-empty-unscheduled`): `0` scheduled instances on that date (e.g., before `createdAt` or rest days when filtered).
  - Scheduled `0%` (`--cell-zero`): scheduled instances > 0, completed = 0.
  - Partial (`--cell-low` for 1–49%, `--cell-mid` for 50–99%).
  - Complete (`--cell-full`): 100% completed.
- **Rationale**: Pure CSS Grid + native `title` / lightweight hover tooltip avoids charting library bundle weight and keeps clicking any cell to jump to that date trivial.

## Risks / Trade-offs

- **Editing `targetPerDay` changes historical denominators** → Mitigation: Acceptable for a POC; clamp/pad `completions[habitId:date]` arrays to the new `targetPerDay` on read/render so UI never crashes or overflows.
- **Browser `localStorage` is volatile (clearing site data loses history)** → Mitigation: Wrap `localStorage` reads/writes in `try/catch` with schema validation fallback so corrupted or unavailable storage degrades gracefully rather than crashing the app.
- **Move across dates near habit `createdAt`** → Mitigation: Allow moving to any unscheduled date up to Today (even a day earlier than `createdAt` if backfilling, or clamp move target `>= createdAt`? Wait: allowing any unscheduled date `<= today` is intuitive, and `isHabitScheduledOnDate` checking explicit `'add'` override before `createdAt` makes moving backward from creation day work seamlessly).
