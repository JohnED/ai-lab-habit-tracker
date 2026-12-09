# Proposal

## Why

The habit tracker currently renders only a light color palette, which can cause eye strain during evening or low-light check-ins and ignores the user's operating system color preference. Adding dark mode with a quick header toggle improves comfort across lighting conditions while remembering the user's preference locally.

## What Changes

- Define a dark color palette in `src/styles/tokens.css` using `[data-theme="dark"]` (covering surfaces, text, borders, shadows, status badges, danger states, modal backdrop, native form `color-scheme`, and 5-level heatmap intensity colors).
- Add a theme hook/storage helper that initializes from a saved `localStorage` preference (`habit-tracker:theme`) or falls back to the OS `prefers-color-scheme: dark` media query on first visit, and applies `data-theme` to `document.documentElement`.
- Add a Light / Dark theme toggle button in the header (`DateNav`) so users can switch themes at any time and persist their choice across reloads.

## Capabilities

### New Capabilities
- `theme-mode`: Automatic initial light/dark theme detection from OS preference, manual light/dark switching from the header, dark-mode visual tokens (including heatmap and form controls), and single-browser persistence.

### Modified Capabilities
<!-- None: no existing specs in `openspec/specs/` are modified. -->

## Impact

- **Styles (`src/styles/tokens.css`, `src/components/HabitFormModal.module.css`)**: Add `[data-theme="dark"]` custom property overrides, `color-scheme: light` / `dark`, and a `--backdrop` token.
- **Theme hook (`src/hooks/useTheme.ts`)**: Manage `'light' | 'dark'` state, read/write `localStorage` safely (with `try/catch`), detect `window.matchMedia('(prefers-color-scheme: dark)')` on first visit, and sync `document.documentElement.dataset.theme`.
- **Header (`src/components/DateNav.tsx`, `src/components/DateNav.module.css`, `src/App.tsx`)**: Render a theme toggle button beside `+ New Habit`.
- **Tests**: Unit tests for `useTheme` (OS preference fallback, toggle, persistence, storage errors) and component tests for the header toggle button.
