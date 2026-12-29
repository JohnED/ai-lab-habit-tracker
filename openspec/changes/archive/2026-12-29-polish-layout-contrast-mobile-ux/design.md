# Design

## Context

See `proposal.md` for motivation and visual review findings. The app uses CSS Modules (`src/components/*.module.css`) backed by centralized design tokens in `src/styles/tokens.css` and mobile base rules in `src/styles/global.css`. ESLint and `src/architecture.test.ts` enforce that all colors and font sizes come from defined tokens rather than hard-coded hex values or ad-hoc font-size literals.

Cross-check against `openspec/specs/`: `habit-board-layout`, `form-accessibility`, and `theme-mode` match current `src/` behavior; no spec drift was found.

## Goals / Non-Goals

**Goals:**
- Resolve mobile wrapping, clipping, and input truncation in `DateNav`, `VisualSummary`, `MoodSection`, and `PainMedicationSection`.
- Improve desktop visual balance in `VisualSummary`, `PainMedicationSection`, and `DayBoard`.
- Refine 30-day strip empty-bar contrast and selected-day indicator geometry.
- Ensure muted text tokens meet WCAG AA (`>= 4.5:1`) in both light and dark themes and Journal toolbar buttons meet `>= 24px` touch targets.

**Non-Goals:**
- Changing domain logic, persisted data shapes, Supabase schemas, or `localStorage` keys.
- Collapsing or redesigning the 10-tile Mood/Stress pickers into dropdowns or accordions (keep existing interaction model intact).
- Adding new npm dependencies.

## Decisions

1. **CSS-first responsive adjustments via existing breakpoints (`<= 640px`)**
   - *Choice:* Use CSS Grid / Flexbox layout rules in each component's `.module.css` file rather than JS viewport listeners.
   - *Rationale:* Zero runtime overhead, works cleanly with SSR/static rendering and Playwright viewport resizing, and keeps components simple.
   - *Alternative considered:* Conditional React rendering by viewport width — rejected as unnecessary complexity.

2. **Token-only contrast refinements in `src/styles/tokens.css`**
   - *Choice:* Adjust muted text, border, and empty-bar surface tokens in `src/styles/tokens.css` (both `:root` light and `[data-theme="dark"]` dark blocks) rather than adding per-component overrides.
   - *Rationale:* Satisfies the repo's design-token lint rules and keeps light/dark themes consistent across all sections.

3. **30-day strip selected-day indicator**
   - *Choice:* Replace the oversized/protruding outline on empty 30-day bars with a subtle ring or bottom/box highlight scaled to the bar container height.
   - *Rationale:* Eliminates the stray `L`-corner visual artifact on empty strips while preserving clear indication of the selected date.

4. **Visual verification via Playwright screenshots**
   - *Choice:* Re-run `npx playwright test --project=chromium` after CSS updates and inspect `e2e/screenshots/desktop-home.png` and `e2e/screenshots/mobile-home.png`.
   - *Rationale:* Confirms layout, alignment, and contrast fixes visually at both `1280×800` and `390×844`.

## Risks / Trade-offs

- [Dark mode regression from light-mode token tweaks] → Verify both light and dark token contrast ratios in `src/styles/tokens.css` so dark mode contrast stays `>= 4.5:1`.
- [Architecture/lint rule failures from ad-hoc CSS values] → Use only existing or newly declared tokens in `src/styles/tokens.css` and run `npm run check` before finishing.
