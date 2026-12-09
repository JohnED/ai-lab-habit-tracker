# Tasks

## 1. Dark-Mode Design Tokens

- [x] 1.1 Add `color-scheme: light`, `--backdrop`, and `:root[data-theme='dark']` overrides (surfaces, text, borders, shadows, accents, badges, danger, backdrop, `color-scheme: dark`, and 5 heatmap intensity levels) in `src/styles/tokens.css`, update `src/components/HabitFormModal.module.css` to use `var(--backdrop)`, and verify `npm run build` succeeds cleanly.

## 2. Theme Hook & Persistence

- [x] 2.1 Implement `useTheme` (`src/hooks/useTheme.ts`) reading `habit-tracker:theme` from `localStorage` with `prefers-color-scheme: dark` fallback on first visit, syncing `document.documentElement.dataset.theme`, and persisting explicit toggles with `try/catch` protection, and verify unit tests in `src/hooks/useTheme.test.ts` cover OS dark/light defaults, manual toggle persistence, saved override of OS preference, and storage errors.

## 3. Header Toggle & Integration

- [x] 3.1 Add an accessible theme toggle button to `src/components/DateNav.tsx` (and `.module.css`), wire `useTheme` in `src/App.tsx`, update component/app tests in `src/components/DateNav.test.tsx` and `src/App.test.tsx` to verify toggling and persistence across reload, and run `npm test` and `npm run build` cleanly.
