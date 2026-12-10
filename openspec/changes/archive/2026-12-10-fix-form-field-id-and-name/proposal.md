# Proposal

## Why

Browsers emit the console/autofill audit warning `"A form field element should have an id or name attribute"` because 13 form controls (`<input>`, `<select>`, `<textarea>`) across 6 React components are missing `id`, `name`, or both, and several controls lack explicit `<label htmlFor>` associations. Adding unique, descriptive `id` and `name` attributes paired with matching `<label htmlFor>` elements eliminates the browser warning and strengthens accessibility without altering user workflows, styling, or persisted data.

## What Changes

- Add unique, descriptive `id` and `name` attributes to all 13 form controls (`<input>`, `<select>`, `<textarea>`) across `HabitFormModal`, `CategoryPicker`, `LifecycleControls`, `HabitRow`, `VisualSummary`, and `MoodSection`.
- Generate per-instance and per-item unique `id` values for controls rendered inside modals and repeated card/entry lists (`HabitRow` inline "Move day" date pickers and `MoodSection` inline mood score/note editors) so static IDs are never duplicated across items.
- Ensure every form control has an associated `<label>` whose `htmlFor` attribute matches the control's `id` — adding `htmlFor` to existing visible wrapping `<label>` elements and replacing standalone `aria-label` attributes on compact inline controls with `.sr-only` `<label htmlFor>` elements that preserve identical accessible names.
- Keep existing validation, submission behavior, CSS Module styling, and `localStorage` persistence schemas completely intact.

## Capabilities

### New Capabilities

- `form-accessibility`: Accessible form field identification (`id` and `name`), unique per-item IDs across repeated lists and cards, and explicit `<label htmlFor>` associations across all interactive form controls.

### Modified Capabilities

<!-- None: existing behavioral requirements across all active specs remain unchanged. -->

## Spec Conflicts & Superseded Behavior

Checked all 9 active specs in `openspec/specs/` (`habit-board-layout`, `habit-card-category-and-grouping`, `habit-card-reordering`, `habit-categories`, `habit-lifecycle`, `habit-notes`, `habit-tracking`, `mood-tracking`, `theme-mode`), the in-flight `add-mood-habit` change in `openspec/changes/add-mood-habit/`, and `openspec/changes/archive/`:

- **No conflicts or superseded requirements:** None of the existing specs define conflicting HTML form-field `id`, `name`, or `<label htmlFor>` rules, and no existing requirements need to be modified or retired. Introducing `form-accessibility` as a dedicated capability avoids overlap with `add-mood-habit`'s pending deltas on `habit-tracking` and `habit-lifecycle`.

## Impact

- **UI Components (`src/components/`):** `HabitFormModal.tsx`, `CategoryPicker.tsx`, `LifecycleControls.tsx`, `HabitRow.tsx`, `VisualSummary.tsx`, `MoodSection.tsx`.
- **Domain, Storage & Styles:** No changes to `src/domain/`, `src/storage/`, `localStorage` keys/schemas, or CSS Module rules (reuses existing `.sr-only` utility in `src/styles/global.css`).
- **Tests (`src/components/*.test.tsx`, `src/App.test.tsx`):** Component and integration assertions verifying non-empty unique `id` and `name` attributes, matching `<label htmlFor>` associations, and zero duplicate IDs across repeated habit cards and mood entries.
