# Tasks

## 1. Habit Modal, Category Picker, and Lifecycle Form Controls

- [x] 1.1 Update `src/components/HabitFormModal.tsx` to add `useId()`-based unique `id`, descriptive `name`, and matching `<label htmlFor>` attributes to the habit name `<input>` (`${titleId}-name` / `habit-name`), daily target `<input>` (`${titleId}-target-per-day` / `target-per-day`), optional note `<textarea>` (`${titleId}-note` / `habit-note`), and schedule `<input type="radio">` controls (`${titleId}-schedule-every-day` and `${titleId}-schedule-specific-days` keeping shared `name="schedule"`), and verify existing and new attribute/label assertions pass in `src/components/HabitFormModal.test.tsx`.
- [x] 1.2 Update `src/components/CategoryPicker.tsx` and `src/components/LifecycleControls.tsx` to add `useId()`-based unique `id` and descriptive `name` attributes to the category `<select>` (`category`), custom category `<input>` (`custom-category`, paired with `<label className="sr-only" htmlFor={...}>Custom category</label>` without redundant `aria-label`), and pause resume-date `<input type="date">` (`resume-on`) with matching `<label htmlFor>`, and verify in `src/components/HabitFormModal.test.tsx` that every rendered modal form control exposes non-empty unique `id`, `name`, and matching `<label htmlFor>` in both standard and built-in Mood Habit modes.

## 2. Summary Filter, Repeated Habit Cards, and Mood Tracker Controls

- [x] 2.1 Update `src/components/VisualSummary.tsx` and `src/components/HabitRow.tsx` to add `useId()`-scoped unique `id`, descriptive `name`, and matching `<label htmlFor>` attributes to the heatmap filter `<select>` (`heatmap-filter`) and the per-card move-day `<input type="date">` (`${rowId}-move-date-${habit.id}` / `move-target-date-${habit.id}`), and verify in `src/components/VisualSummary.test.tsx` and `src/components/DayBoard.test.tsx` (including opening "Move day" on two scheduled habit cards simultaneously and asserting zero duplicate `id` values).
- [x] 2.2 Update `src/components/MoodSection.tsx` to add `useId()`-scoped unique `id` and descriptive `name` attributes (incorporating `entry.id` on repeated mood entry editors: `mood-checkin-note`, `mood-entry-score-${entry.id}`, `mood-entry-note-${entry.id}`) paired with matching `.sr-only` `<label htmlFor>` elements (replacing standalone `aria-label` attributes while preserving exact label text), and verify in `src/components/MoodSection.test.tsx` across multiple mood entries.

## 3. End-to-End Audit & Verification

- [x] 3.1 Add an integration test in `src/App.test.tsx` verifying that across rendered views, create/edit modals, move-day popovers, and mood check-in/entry editors, every rendered `input`, `select`, and `textarea` has non-empty `id` and `name` attributes, an associated `<label>` (`control.labels.length > 0`), and globally unique `id` values while existing form workflows and `localStorage` persistence remain intact.
- [x] 3.2 Run `openspec validate --strict` (and `openspec validate --all --strict`) in the repository root and confirm `fix-form-field-id-and-name` and all specs pass strict validation with zero errors or warnings and no contradictory requirements in the delta specs.
- [x] 3.3 Run `npm run check` (`lint`, `format:check`, `typecheck`, `test`, `build`) and confirm all checks pass cleanly with zero warnings or errors.
