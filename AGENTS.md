# Repository Rules

## Code Reviews

- Save every code review report in the `Code Review/` folder at the repository root.
- Include a UTC date and time stamp in the filename (`Code Review/code-review-YYYY-MM-DD_HH-MM-SSZ.md`) and a `**Date:** YYYY-MM-DD HH:MM:SS UTC` header inside the document.
- Use repository-relative Markdown links (`../src/...`) so links resolve in both GitHub and local editors.
- Commit saved code reviews to Git.

## Coding Standards

- **Domain purity (`src/domain/`):** Keep domain logic side-effect free in focused modules (`types.ts`, `dates.ts`, `categories.ts`, `schedule.ts`, `lifecycle.ts`, `summary.ts`) re-exported through `src/domain/habits.ts`. Use local `YYYY-MM-DD` dates (`isDateKey`, `formatLocalDate`, `parseLocalDate`) — never UTC ISO slicing.
- **Unified error contract:** Use `Result<T>` (`ok()` / `err()`) and `StateResult<T>` for fallible domain and hook operations. Keep validation rules and error messages in `src/domain/` and call them from UI/storage layers rather than duplicating them.
- **Storage & hooks (`src/storage/`, `src/hooks/`):** Route all `localStorage` access through `src/storage/preferences.ts` or `src/storage/localStorage.ts` (never directly in components). Keep `setState` updaters pure — persist side effects in `useEffect`. Keep `useHabitTracker` actions referentially stable via `stateRef`.
- **Naming consistency:** Keep action verb stems aligned across domain, hook, and props (`rescheduleOccurrence`/`onReschedule`, `reorderHabit`/`onReorder`, `addBonusOccurrence`/`onAddBonus`, `removeAddedOccurrence`/`onRemoveBonus`, `toggleHabitSlot`/`onToggleSlot`).
- **Styling (`src/styles/`):** Use CSS custom properties from `src/styles/tokens.css` (colors, spacing, typography `--text-*`, control sizes `--size-*`) and compose button/badge primitives from `src/styles/shared.module.css` via CSS Modules `composes:`. Avoid hard-coded colors or ad-hoc `font-size` literals.
- **Verification gate:** Run `npm run check` (`lint`, `format:check`, `typecheck`, `test`, `build`) before considering any change complete.
