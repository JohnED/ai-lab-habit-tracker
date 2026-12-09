# Tasks

## 1. Project Setup and Styling Tokens

- [x] 1.1 Initialize the Vite React + TypeScript project (`package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`) with Vitest and React Testing Library configured, and verify `npm run build` and `npm test` execute cleanly.
- [x] 1.2 Create shared CSS custom properties and base reset (`src/styles/tokens.css`, `src/styles/global.css`) defining layout, color, and heatmap intensity variables, and verify the root shell renders in dev mode without missing styles.

## 2. Habit Domain Model, Schedule Logic, and `localStorage` Persistence

- [x] 2.1 Implement local date helpers (`YYYY-MM-DD` formatting, weekday extraction, prev/next/range generation) and habit state types (`Habit`, `DateOverride`, `TrackerState`) in `src/domain/habits.ts`, and verify unit tests cover local date arithmetic without UTC off-by-one shifts.
- [x] 2.2 Implement schedule resolution, instance check-off toggling, target clamping on edit, move forward/back overrides, bonus-day add/remove, and daily/12-week heatmap aggregation helpers in `src/domain/habits.ts`, and verify unit tests cover multi-instance (`4x/day`), weekday filtering, move conflicts, bonus days, and pre-`createdAt` neutral days.
- [x] 2.3 Implement versioned `localStorage` load/save helpers (`src/storage/localStorage.ts`) with malformed-JSON fallback and React state hook (`src/hooks/useHabitTracker.ts`), and verify unit tests confirm state persists and restores across reloads and degrades safely on invalid storage data.

## 3. Habit Management, Check-Off Board, and Schedule Override UI

- [x] 3.1 Build the Add/Edit Habit modal (`src/components/HabitFormModal.tsx` and `.module.css`) supporting name validation, daily count (`N >= 1`), every-day or weekday multi-select pills, and confirmed deletion, and verify component tests cover creation, validation errors, editing, and deletion.
- [x] 3.2 Build the Day Check-Off Board (`src/components/DayBoard.tsx`, `src/components/HabitRow.tsx`, and `.module.css`) rendering `N` interactive checkable slots per scheduled habit, completion counter (`2 / 4`), Move-day date picker popover (rejecting already-scheduled target dates), and collapsible off-schedule habits drawer with `+ Add for this day` / remove bonus controls, and verify component tests cover slot toggling, moving occurrences forward/back, and bonus days.

## 4. Date Navigation, Visual Progress Summary, and Heatmap

- [x] 4.1 Build the Header and Date Navigation bar (`src/components/DateNav.tsx` and `.module.css`) with `< Prev`, `Today`, disabled future `Next >`, and `+ New Habit` trigger, and verify component tests confirm Today defaults and future-date navigation guards.
- [x] 4.2 Build the Visual Summary (`src/components/VisualSummary.tsx` and `.module.css`) featuring the selected day's SVG completion ring/counter and the 12-week calendar heatmap with `All Habits` / single-habit filter, hover/focus tooltips, neutral pre-creation/rest-day shading, and cell click-to-navigate, and verify component tests cover ratio shading buckets, filtering, and clicking a cell to change the active date.

## 5. End-to-End Integration Verification

- [ ] 5.1 Wire all components together in `src/App.tsx`, run the full test suite (`npm test`) and production build (`npm run build`), and manually verify in a browser that creating a `4x/day` habit and a `Mon/Wed/Fri` habit, checking off slots, moving a day, adding a bonus day, filtering the heatmap, and reloading the page all work end-to-end.
