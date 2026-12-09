# Design

## Context

See `proposal.md` for motivation and scope. All 7 existing OpenSpec specs in `openspec/specs/` define the required externally observable behavior, DOM semantics, accessibility labels, and `localStorage` schemas (`habit-tracker:v1`, `habit-tracker:theme`, `habit-tracker:group-by-category`). Because `skip_specs: true` is set, every change below must preserve all stored data formats, UI workflows, and observable behaviors while cleaning up internal code structure, performance, and standardization.

## Goals / Non-Goals

**Goals:**
- Enforce TypeScript, React Hooks, and formatting standards automatically via ESLint (`eslint.config.js`) and Prettier (`.prettierrc`).
- Eliminate stale-state overwrites and unstable action identities in `useHabitTracker`, eliminate side effects in `setState` updaters, and memoize expensive board/heatmap computations.
- Unify error handling (`Result<T>`), `localStorage` preference management, domain validators/status helpers, action naming, CSS button/badge primitives, and test helpers.
- Split oversized modules (`src/domain/habits.ts`, `DayBoard.tsx`, `HabitFormModal.tsx`) into focused, maintainable units without breaking existing imports.

**Non-Goals:**
- Changing `localStorage` schemas, keys, or migration behavior.
- Changing any user-facing copy, UI controls, visual layout breakpoints, or ARIA behavior required by existing specs (except fixing the invalid `role="grid"` children hierarchy in `VisualSummary` and narrow-mobile `min-width` overflow).
- Introducing external state-management or UI-component libraries.

## Decisions

### 1. ESLint + Prettier Tooling Setup
- **Choice**: Configure ESLint 9 flat config (`eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`, `eslint-config-prettier`) and `.prettierrc`, with `"lint": "eslint ."`, `"format": "prettier --write ."`, and `"typecheck": "tsc -b"` in `package.json`.
- **Rationale**: Catches `react-hooks/exhaustive-deps`, unused variables, and style drift at build/CI time instead of relying on manual review.

### 2. Stable `useHabitTracker` via State Ref + Unified `Result<T>`
- **Choice**: Define `export type Result<T = void> = { ok: true; value: T } | { ok: false; error: string }` in `src/domain/types.ts` (plus convenience constructors `ok()` / `err()`). Fallible domain transitions (`pauseHabit`, `rescheduleOccurrence`, `addBonusOccurrence`, `addCategory`) return `{ state: TrackerState; result: Result<T> }`. In `useHabitTracker`, keep `stateRef.current` synchronized with committed state and update it immediately inside action callbacks so sequential dispatches in the same event read the latest state, allowing `actions` to be memoized with empty `[]` dependencies.
- **Rationale**: Fixes stale-state overwrites when multiple mutations occur in one tick, keeps action props referentially stable for child memoization, and replaces three inconsistent error shapes (`string | null`, `{ error? }`, `{ category?, error? }`) with one typed contract.
- **Alternatives considered**:
  - *`useReducer`*: Does not synchronously return validation results (`Result<T>`) from `dispatch`, requiring ref-sidecars anyway.

### 3. Modularized Domain Layer (`src/domain/`) with Barrel Re-Export
- **Choice**: Split `src/domain/habits.ts` into focused modules:
  - `types.ts` — domain types (`Habit`, `HabitInput`, `TrackerState`, `DateOverride`, `InactivePeriod`, `Result`, `DaySummary`, etc.) and shared constants (`ALL_WEEKDAYS`, `DEFAULT_CATEGORIES`, `ALL_FILTER`, `CATEGORY_FILTER_PREFIX`, `UNCATEGORIZED_FILTER_VALUE`, `UNCATEGORIZED_LABEL`, `DEFAULT_HEATMAP_DAYS`)
  - `dates.ts` — local `YYYY-MM-DD` formatting/parsing, `isDateKey`, `getTodayKey`, `getWeekday`, `addDays`, `getDateRange`, `formatDisplayDate`, `entryKey`, `belongsToHabit`
  - `categories.ts` — `validateCategoryName`, `addCategory`, `resolveOptionalCategory`, `groupByCategory`
  - `schedule.ts` — `validateHabitInput`, `addHabit`, `updateHabit` (skipping completion clamping when `targetPerDay` is unchanged), `deleteHabit`, `reorderHabit`, `getHabitSlots`, `toggleHabitSlot`, `getScheduleReason`, `isHabitScheduledOnDate`, `rescheduleOccurrence`, `addBonusOccurrence`, `removeAddedOccurrence`, and shared `applyAddOverride` helper
  - `lifecycle.ts` — `validateResumeDate`, `getInactivePeriodOnDate`, `getHabitStatusOnDate`, `describeHabitStatus`, `pauseHabit`, `endHabit`, `restartHabit`
  - `summary.ts` — zero-allocation `countCompletedSlots`, `resolveFilteredHabits`, `getDaySummary`, `getHeatmapDays` (resolving filter once before iterating days)
  - `habits.ts` — barrel file re-exporting the public domain API so existing import paths keep working seamlessly.
- **Rationale**: Keeps every module small (~60–170 lines) and single-purpose while avoiding unnecessary churn across callers.

### 4. Centralized Storage & Pure `usePreference` Hook
- **Choice**: Move `getDefaultStorage` and key constants into `src/storage/localStorage.ts` / `src/storage/preferences.ts` (`STORAGE_KEY`, `THEME_STORAGE_KEY`, `GROUP_BY_CATEGORY_KEY`, `readPreference`, `writePreference`). Add `src/hooks/usePreference.ts` that reads once via `readPreference`, writes via `useEffect` (skipping the initial mount write with a ref), and removes side effects inside `setState` updaters from `useTheme` and `DayBoard`. `App.tsx` owns the `usePreference(GROUP_BY_CATEGORY_KEY, false)` state and passes `grouped` / `onToggleGrouped` to `DayBoard` (defaulting cleanly when optional in isolated tests or via props). Remove redundant `storage === undefined` ternary branches in `useHabitTracker` and `useTheme`.
- **Rationale**: Eliminates three duplicate `getDefaultStorage` implementations, keeps components free of direct `localStorage` calls, and satisfies React StrictMode purity.

### 5. Consistent Naming Across Layers (Preserving UI Labels)
- **Choice**: Use consistent verb stems across domain, hook, and component props:
  - `rescheduleOccurrence` (domain & hook) → `onReschedule` (props)
  - `reorderHabit` (domain & hook) → `onReorder` (props)
  - `addBonusOccurrence` / `removeAddedOccurrence` (domain & hook) → `onAddBonus` / `onRemoveBonus` (props)
  - `toggleHabitSlot` (domain & hook) → `onToggleSlot` (props)
  - `pauseHabit` / `endHabit` / `restartHabit` (domain & hook) → `onPause` / `onEnd` / `onRestart` (props)
  User-visible labels and ARIA attributes required by existing specs (`Move day`, `Move <name> earlier`, `Move <name> later`, `+ Add for this day`, `Remove bonus`, `Resume`, `Restart`) remain unchanged.

### 6. Component Decomposition, Memoization & Shared CSS Primitives
- **Choice**:
  - **Tokens & shared CSS**: Add typography tokens (`--text-xs` 0.75rem through `--text-xl` 1.5rem, folding `0.72rem` → `--text-xs` and `0.9375rem` → `--text-base`) and control-size tokens (`--size-slot: 32px`, `--size-reorder: 24px`, `--size-cell: 14px`) to `src/styles/tokens.css`. Create `src/styles/shared.module.css` with `.btn`, `.btnPrimary`, `.btnSecondary`, `.btnDanger`, `.btnGhost`, `.btnLink`, `.badge` (and variants) and compose them via CSS Modules `composes:` across `DateNav`, `DayBoard`, `HabitRow`, and `HabitFormModal`.
  - **VisualSummary optimization & ARIA fix**: Memoize `day` (`[state, date]`) and `days` (`[state, today, activeFilter]`) with `useMemo`. Isolate the hover/focus tooltip or keep `hovered` lightweight without recomputing `days`. Group heatmap week columns into `<div role="row" className={styles.gridRow}>` (or 7 row wrappers) so `role="grid"` strictly contains `role="row"` → `role="gridcell"`, and relax `.heatmapBlock { min-width }` to prevent narrow-phone overflow.
  - **DayBoard & HabitFormModal decomposition**: Extract `src/components/Drawer.tsx` (reusable collapsible drawer used for both off-schedule and paused/ended habits), `src/hooks/useDragReorder.ts` (drag-and-drop state/handlers), `src/components/CategoryPicker.tsx`, and `src/components/LifecycleControls.tsx`. Memoize `DayBoard` derived lists/groups (`scheduled`, `offSchedule`, `inactive`, `groups`), require `today: DateKey` on `DayBoard`, and surface `onAddBonus` errors cleanly if returned.
  - **App modal state**: Change `ModalState` in `App.tsx` to `{ mode: 'edit'; habitId: string }` and resolve `habit` from `tracker.state.habits` so modal state never drifts stale.
  - **Shared test helpers**: Extract `memoryStorage`, `createHabit`, `scheduledNames`, `cell`, and `seedHabits` into `src/test/helpers.ts`.

## Risks / Trade-offs

- **Touch surface (~20 files across domain, storage, hooks, components, CSS, tests)** → Mitigation: Execute in 3 incremental verified phases matching the review plan (`lint` + `typecheck` + `npm test` + `npm run build` green after each step) and keep barrel exports in `src/domain/habits.ts` so module splitting never breaks imports.
- **Installing ESLint/Prettier in sandboxed environment** → Mitigation: Check offline npm cache first; if network is needed for `npm install`, invoke `BypassSandbox: true` only for that single `npm install` step while keeping lint, build, and test runs sandboxed.
- **Changing `DayBoard` props (`today` required, `grouped`/`onToggleGrouped` lifted)** → Mitigation: Verify every test harness (`DayBoard.test.tsx`, `App.test.tsx`) passes `today` and manages or passes `grouped` cleanly while still supporting the persisted `GROUP_BY_CATEGORY_KEY` behavior via `App.tsx` (or `usePreference`).
