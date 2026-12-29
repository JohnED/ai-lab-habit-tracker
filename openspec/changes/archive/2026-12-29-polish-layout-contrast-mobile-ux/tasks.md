# Tasks

## 1. Design Tokens & Contrast

- [x] 1.1 Audit and refine muted text, empty-bar surface, and disabled-control tokens in `src/styles/tokens.css` (both light and dark themes) so muted captions and ring percentages meet WCAG AA (`>= 4.5:1`) and empty 30-day bars are clearly visible; verify with `npm run lint` and `src/architecture.test.ts`.

## 2. Mobile & Desktop Header and Visual Summary

- [x] 2.1 Update `src/components/DateNav.module.css` (and `DateNav.tsx` only if needed) so on `<= 640px` viewports the active date and `Today` badge sit on a single unbroken row above `< Prev`, `Today`, and `Next >`; verify with `npx vitest run src/components/DateNav.test.tsx`.
- [x] 2.2 Update `src/components/VisualSummary.module.css` to stack the completion ring above the 12-week heatmap on `<= 640px` viewports, tighten desktop alignment with the `All Habits` filter dropdown, and fix the 30-day strip selected-day highlight so it aligns proportionally with empty bars; verify with `npx vitest run src/components/VisualSummary.test.tsx`.

## 3. Check-In Forms, Habit Cards & Journal Toolbar

- [x] 3.1 Update `src/components/MoodSection.module.css` and `src/components/PainMedicationSection.module.css` so mobile note inputs span full width above their submit buttons and desktop Pain Medications fields align cleanly; verify with `npx vitest run src/components/MoodSection.test.tsx src/components/PainMedicationSection.test.tsx`.
- [x] 3.2 Update `src/components/HabitRow.module.css`, `src/components/DayBoard.module.css`, and `src/components/JournalSection.module.css` to improve habit card internal spacing, align the `Group by category` toggle cleanly, and ensure Journal toolbar buttons meet `>= 24px` touch targets on mobile; verify with `npx vitest run src/components/DayBoard.test.tsx src/components/JournalSection.test.tsx`.

## 4. End-to-End & Visual Verification

- [x] 4.1 Run `npm run check` and `openspec validate --all --strict` and confirm zero errors or warnings.
- [x] 4.2 Run `npx playwright test --project=chromium` and visually inspect refreshed `e2e/screenshots/desktop-home.png` and `e2e/screenshots/mobile-home.png` to confirm all layout, spacing, alignment, and contrast issues are resolved.
