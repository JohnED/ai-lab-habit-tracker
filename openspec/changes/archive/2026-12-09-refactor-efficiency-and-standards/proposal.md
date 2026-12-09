# Proposal

## Why

Six rapid feature iterations left the habit tracker with solid architecture at the core, but drifted conventions, duplicated UI/domain logic, unmemoized heatmap and board computations, and no automated lint/formatting guard rails (documented in [Code Review/code-review-2026-12-09_19-35-14Z.md](../../../Code%20Review/code-review-2026-12-09_19-35-14Z.md)). Bundling Phases 1–3 of that review into one coordinated cleanup eliminates latent state bugs, improves rendering efficiency, and standardizes conventions across TypeScript, CSS, and tests without changing any user-facing behavior.

## What Changes

- **Phase 1 — Guard rails & runtime efficiency**:
  - Add ESLint (`typescript-eslint`, `eslint-plugin-react-hooks`), Prettier, and `lint` / `format` / `typecheck` scripts in `package.json`.
  - Fix stale-state closures and unstable action references in `src/hooks/useHabitTracker.ts` using a state ref alongside `setState`.
  - Memoize heatmap and day-board derived calculations (`VisualSummary.tsx`, `DayBoard.tsx`) and eliminate per-day array allocations (`countCompletedSlots`, single-pass filter resolution) in the domain summary helpers.
  - Move `localStorage` writes out of React `setState` updater functions (`useTheme.ts`, `DayBoard.tsx`) into `useEffect`.
- **Phase 2 — Unified conventions & shared domain contracts**:
  - Standardize fallible domain and hook return values on a single `Result<T>` convention (`{ ok: true; value: T } | { ok: false; error: string }`).
  - Centralize all `localStorage` keys, read/write helpers, and `usePreference` hook into `src/storage/`, removing direct `localStorage` access from components (`DayBoard.tsx`) and removing redundant `storage === undefined` branches and initial-mount no-op writes.
  - Export shared domain validators and helpers (`validateResumeDate`, `validateCategoryName`, `isDateKey`, `describeHabitStatus`, `groupByCategory`, `resolveOptionalCategory`, `applyAddOverride`, `belongsToHabit`) so components and storage reuse domain rules verbatim.
  - Standardize action verb naming across domain, hook, and component props (`rescheduleOccurrence`/`onReschedule`, `reorderHabit`/`onReorder`, `addBonusOccurrence`/`onAddBonus`, `removeAddedOccurrence`/`onRemoveBonus`, `toggleHabitSlot`/`onToggleSlot`), fix `today` prop defaults (`DayBoard` requires `today`), surface `onAddBonus` errors, and resolve `ModalState` in `App.tsx` by `habitId`.
- **Phase 3 — Module structure, CSS standardization, & test consolidation**:
  - Split `src/domain/habits.ts` (642 lines) into focused domain modules (`types.ts`, `dates.ts`, `categories.ts`, `schedule.ts`, `lifecycle.ts`, `summary.ts`, and `habits.ts` barrel re-exports), and skip completion re-clamping in `updateHabit` when `targetPerDay` is unchanged.
  - Decompose `DayBoard.tsx` and `HabitFormModal.tsx` into cohesive subcomponents and hooks (`<Drawer>`, `useDragReorder`, `<CategoryPicker>`, `<LifecycleControls>`).
  - Add typography scale and control-size tokens in `src/styles/tokens.css`, introduce `src/styles/shared.module.css` for button and badge primitives composed across component stylesheets, fix ARIA `role="grid"` / `row` structure and narrow-mobile `min-width` in `VisualSummary`, and extract shared test helpers into `src/test/helpers.ts`.

## Capabilities

### New Capabilities
<!-- None: pure internal refactoring, tooling, and standardization (`skip_specs: true`). -->

### Modified Capabilities
<!-- None: externally observable behavior across all 7 existing specs remains unchanged. -->

## Impact

- **Tooling & Config (`package.json`, `eslint.config.js`, `.prettierrc`)**: Add ESLint + Prettier devDependencies and npm scripts.
- **Domain (`src/domain/*.ts`)**: Modularized files with barrel `src/domain/habits.ts`, unified `Result<T>` returns, zero-allocation summary math, shared validators/status formatter/grouping helpers.
- **Storage & Hooks (`src/storage/*.ts`, `src/hooks/*.ts`)**: Unified storage/preference helpers, stable `useHabitTracker` actions via `useRef`, `usePreference` hook, and `useDragReorder` hook.
- **UI & Styles (`src/styles/*.css`, `src/components/*.tsx`, `src/components/*.module.css`, `src/App.tsx`)**: Typography/size tokens, shared button/badge CSS module, decomposed modal/board components, memoized rendering, consistent `today` and `ModalState` handling.
- **Tests (`src/test/helpers.ts`, `src/**/*.test.ts`, `src/**/*.test.tsx`)**: Shared test helpers and updates to match unified `Result<T>` and renamed internal APIs while preserving all 62 behavioral test cases.
