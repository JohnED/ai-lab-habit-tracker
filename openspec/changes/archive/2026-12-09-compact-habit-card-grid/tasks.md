# Tasks

## 1. Container & Responsive Grid Layout

- [x] 1.1 Increase `--max-width` in `src/styles/tokens.css` from `880px` to `1120px` and update `.list` in `src/components/DayBoard.module.css` to a responsive CSS Grid (4 columns at `>= 960px`, 3 columns at `680px–959px`, 2 columns at `440px–679px`, 1 column below `440px`, with `minmax(0, 1fr)` and `align-items: start`), and verify `npm run build` succeeds without CSS issues.

## 2. Compact Habit Card Styling

- [x] 2.1 Tighten `src/components/HabitRow.module.css` for compact grid cards (reduced padding, `32px` checkable slot circles, safe text wrapping for long habit names, aligned footer actions, and `max-width: 100%` on the Move-day date input so the popover stays within narrow columns), and verify all existing tests in `src/components/DayBoard.test.tsx` continue to pass.

## 3. Verification

- [ ] 3.1 Run the full test suite (`npm test`) and production build (`npm run build`), and verify in the browser at wide (`>= 960px`), medium (`~768px`), and mobile (`~390px`) widths that habit cards display 4, 3, and 1–2 per row with usable slots and Move-day popovers.
