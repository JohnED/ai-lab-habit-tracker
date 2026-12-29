# Proposal

## Why

A Playwright visual review of the desktop (`1280×800`) and mobile (`390×844`) home screen revealed several layout, alignment, spacing, and contrast issues—most notably on mobile, where the date header wraps onto four lines, the 12-week heatmap is squeezed beside the progress ring, and check-in note inputs truncate or stop short of full width. Fixing these now improves daily usability on phones and desktops while keeping the design system consistent and WCAG AA compliant.

## What Changes

- **Mobile date navigation:** Stack the active date and `Today` badge on their own row above the `< Prev` / `Today` / `Next >` controls on narrow viewports so the date never wraps onto multiple narrow lines.
- **Visual summary & 30-day strips:**
  - Stack the completion ring above the 12-week heatmap on mobile so the `Last 12 weeks` heading and heatmap grid have full width without clipping.
  - Tighten desktop alignment between the 12-week heatmap and the `All Habits` filter dropdown.
  - Refine the 30-day strip empty-bar contrast and the selected/today day highlight so it reads cleanly on both desktop and mobile without an oversized `L`-shaped corner.
- **Consistent check-in form responsiveness:**
  - Make `Mood Check-In` stack its note input (full width) above the `Log mood` button on mobile, matching `Work Stress` and `Home Stress`.
  - Make `Pain Medications` expand its `Note (optional)` input to full width on mobile and balance field widths on desktop.
- **Habit card & Journal polish:**
  - Add balanced internal breathing room inside habit cards (between the category badge, check-in slot, and `Edit` footer) and align the `Group by category` toggle cleanly with the board header.
  - Verify Journal formatting toolbar buttons (`B`, `I`, `U`, `1.`, `•`) meet the `>= 24px` mobile touch-target minimum.
- **Contrast audit & token refinement:**
  - Ensure muted captions, ring percentage text, empty 30-day strip bars, and disabled controls meet WCAG AA (`>= 4.5:1` for text, clear visual affordance for UI components) in both light and dark themes using existing CSS tokens in `src/styles/tokens.css`.
- **Visual regression verification:** Re-run `npx playwright test --project=chromium` and visually inspect updated desktop and mobile screenshots.

## Capabilities

### New Capabilities
- `responsive-dashboard-layout`: Defines responsive mobile/desktop layout, alignment, spacing, touch-target, and contrast requirements across the dashboard header, visual summary, check-in sections, habit board controls, and journal toolbar.

### Modified Capabilities
<!-- No existing spec requirements are changing; habit-board-layout's 4/3/2/1 responsive column grid remains intact. -->

## Spec Conflicts & Superseded Behavior

- Checked `openspec/specs/` (`habit-board-layout`, `form-accessibility`, `theme-mode`). No existing spec requirements conflict with or are superseded by this change.
- `habit-board-layout` continues to govern the 4/3/2/1 responsive habit card grid; this change refines spacing, alignment, contrast, and mobile stacking around it without altering grid column breakpoints or domain behavior.

## Data Compatibility & Migration Impact

- None. This is a presentation-only CSS and layout change. No persisted state, `localStorage` keys, backup/restore formats, Supabase tables, or RPCs are modified.

## Impact

- **Styles & Components:** `src/styles/tokens.css`, `src/components/DateNav.module.css`, `src/components/VisualSummary.module.css`, `src/components/MoodSection.module.css`, `src/components/PainMedicationSection.module.css`, `src/components/HabitRow.module.css`, `src/components/DayBoard.module.css`, and `src/components/JournalSection.module.css` (plus minor JSX wrapper adjustments only if needed for semantic stacking).
- **Tests:** Existing unit tests (`npm run check`) and Playwright smoke test (`e2e/smoke.spec.ts`) with refreshed desktop/mobile screenshots.
