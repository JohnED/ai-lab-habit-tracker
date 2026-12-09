# Design

## Context

See `proposal.md` for motivation and `specs/theme-mode/spec.md` for observable requirements. All components already consume semantic CSS custom properties from `src/styles/tokens.css` (surfaces, text, borders, accents, status badges, and 5 heatmap cell variables). The only hardcoded color outside `tokens.css` is the modal backdrop `rgba(15, 23, 42, 0.45)` in `src/components/HabitFormModal.module.css`.

## Goals / Non-Goals

**Goals:**
- Switch the entire UI cleanly via CSS custom properties on `:root[data-theme="dark"]` with zero component-level conditional styling.
- Keep `color-scheme: dark` in sync so native `<input type="date">`, `<select>`, and scrollbars match the dark theme.
- Store the theme preference in its own `localStorage` key (`habit-tracker:theme`) rather than inside `TrackerState` so theme changes don't dirty habit domain data.

**Non-Goals:**
- A three-way `System / Light / Dark` picker (user chose a two-state Light / Dark toggle that defaults to OS preference on first visit).
- Custom user-editable accent colors or multiple themes beyond Light and Dark.

## Decisions

### 1. Attribute-Driven Tokens (`data-theme="dark"`) + `color-scheme`
- **Choice**: Keep light tokens on `:root` (`color-scheme: light`) and override all surface, text, border, shadow, accent, badge, danger, backdrop, and heatmap tokens under `:root[data-theme="dark"]` (`color-scheme: dark`).
- **Rationale**: Explicit `data-theme` allows a user's manual toggle to override `prefers-color-scheme` cleanly without duplicating CSS rules inside `@media (prefers-color-scheme: dark)`.
- **Dark palette highlights**:
  - `--bg-canvas: #0f1419`, `--bg-surface: #171e26`, `--bg-subtle: #1f2933`, `--bg-hover: #283441`
  - `--text-primary: #eef2f6`, `--text-secondary: #a8b5c4`, `--text-muted: #7b8a9b`
  - `--border-subtle: #283441`, `--border-strong: #3b4b5c`
  - `--accent-primary: #22c55e`, `--accent-primary-hover: #16a34a`, `--accent-soft: #143624`, `--accent-ring-track: #283441`
  - Heatmap cells: `--cell-empty-unscheduled: #1b232c`, `--cell-zero: #2b3642`, `--cell-low: #14532d`, `--cell-mid: #16a34a`, `--cell-full: #4ade80`

### 2. Dedicated `useTheme` Hook (`src/hooks/useTheme.ts`)
- **Choice**: Export `THEME_STORAGE_KEY = 'habit-tracker:theme'`, `Theme = 'light' | 'dark'`, and `useTheme()` returning `{ theme, toggleTheme }`.
  - Initialization: check `localStorage.getItem(THEME_STORAGE_KEY)` for `'light' | 'dark'`; if absent or invalid, check `window.matchMedia?.('(prefers-color-scheme: dark)').matches` and default to `'dark'` if true, else `'light'`.
  - Sync `document.documentElement.dataset.theme = theme` in `useEffect`.
  - Persist to `localStorage` only when the user explicitly toggles (so if they never toggled, future visits continue following OS preference).
- **Rationale**: Clean separation from habit domain state, safe in jsdom tests where `window.matchMedia` may be undefined, and respects OS changes until the user makes an explicit choice.

## Risks / Trade-offs

- **Brief flash of light theme before React mounts if OS/saved theme is dark** → Mitigation: Acceptable for a local POC; optionally can add a tiny inline script in `index.html` if desired, or keep it purely in `useTheme` for simplicity. Keeping it in `useTheme` avoids duplicating key names in HTML.
