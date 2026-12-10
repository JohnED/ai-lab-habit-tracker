# Design

## Context

See `proposal.md` for motivation and `specs/form-accessibility/spec.md` for behavioral requirements.

### Spec-to-Code Cross-Check

Cross-checked all 9 active specs in `openspec/specs/` against `src/` before designing:

- None of the 9 active specs (`habit-board-layout`, `habit-card-category-and-grouping`, `habit-card-reordering`, `habit-categories`, `habit-lifecycle`, `habit-notes`, `habit-tracking`, `mood-tracking`, `theme-mode`) currently specify HTML `id`, `name`, or `<label htmlFor>` attribute contracts on form controls.
- **Unarchived in-flight change drift noted:** `src/` already contains the completed `add-mood-habit` implementation (e.g., `src/domain/moodHabit.ts`, restricted Mood Habit edit mode in `src/components/HabitFormModal.tsx`, read-only slots in `src/components/HabitRow.tsx`), while its delta specs remain in `openspec/changes/add-mood-habit/specs/` awaiting archive into `openspec/specs/`. This design accounts for both standard and built-in Mood Habit modal states without modifying `add-mood-habit`'s target specs.
- **Complete audit of all 13 production form controls in `src/`:** Every production `<input>`, `<select>`, and `<textarea>` element across the 6 form-bearing components (`HabitFormModal.tsx`, `CategoryPicker.tsx`, `LifecycleControls.tsx`, `HabitRow.tsx`, `VisualSummary.tsx`, `MoodSection.tsx`) is currently missing `id`, `name`, or both (10 lack both `id` and `name`, 1 `<textarea>` lacks `name`, and 2 schedule radio `<input>` elements lack `id`).

## Goals / Non-Goals

**Goals:**
- Eliminate the browser console/autofill warning `"A form field element should have an id or name attribute"` across every rendered view, modal, popover, and inline editor.
- Guarantee globally unique `id` values across the entire document, including simultaneously mounted modals and repeated list/card items (`HabitRow` move-day forms and `MoodSection` entry editors).
- Pair every form control with an explicit `<label htmlFor>` matching its `id` while preserving all existing accessible label strings, CSS Module selectors, and layout geometry.

**Non-Goals:**
- Modifying domain logic (`src/domain/`), `localStorage` persistence schemas or keys (`src/storage/`), or hook APIs (`src/hooks/`).
- Changing CSS Module stylesheets (`*.module.css`) or visual presentation.
- Converting controlled React form inputs into uncontrolled `FormData`-driven submissions.

## Decisions

### 1. `useId()`-Prefixed Descriptive `id`s with Item-Scoped Suffixes in Repeated Lists

- **Decision:** Call React `useId()` in each of the 6 form-bearing components and compose descriptive `id` values from that prefix, appending item identifiers for controls inside repeated cards/entries (`habit.id` in `HabitRow`, `entry.id` in `MoodSection`). Assign descriptive kebab-case `name` attributes to every control, keeping shared `name="schedule"` across the two schedule radio buttons inside `HabitFormModal`'s `<form>` so native radio grouping remains intact.

| # | Component | Control | `id` | `name` | Label Association |
|---|-----------|---------|------|--------|-------------------|
| 1 | `HabitFormModal.tsx` | Name `<input type="text">` | `${titleId}-name` | `habit-name` | Wrapping `<label htmlFor={`${titleId}-name`}>` |
| 2 | `HabitFormModal.tsx` | Daily target `<input type="number">` | `${titleId}-target-per-day` | `target-per-day` | Wrapping `<label htmlFor={`${titleId}-target-per-day`}>` |
| 3 | `HabitFormModal.tsx` | Note `<textarea>` | `${titleId}-note` *(existing)* | `habit-note` | `<label htmlFor={`${titleId}-note`}>` *(existing)* |
| 4 | `HabitFormModal.tsx` | Schedule "Every day" `<input type="radio">` | `${titleId}-schedule-every-day` | `schedule` *(existing)* | Wrapping `<label htmlFor={`${titleId}-schedule-every-day`}>` |
| 5 | `HabitFormModal.tsx` | Schedule "Specific days" `<input type="radio">` | `${titleId}-schedule-specific-days` | `schedule` *(existing)* | Wrapping `<label htmlFor={`${titleId}-schedule-specific-days`}>` |
| 6 | `CategoryPicker.tsx` | Category `<select>` | `${pickerId}-category` | `category` | Wrapping `<label htmlFor={`${pickerId}-category`}>` |
| 7 | `CategoryPicker.tsx` | Custom category `<input type="text">` | `${pickerId}-custom-category` | `custom-category` | `<label className="sr-only" htmlFor={`${pickerId}-custom-category`}>Custom category</label>` |
| 8 | `LifecycleControls.tsx` | Resume on `<input type="date">` | `${lifecycleId}-resume-on` | `resume-on` | Wrapping `<label htmlFor={`${lifecycleId}-resume-on`}>` |
| 9 | `HabitRow.tsx` *(repeated card)* | Move target date `<input type="date">` | `${rowId}-move-date-${habit.id}` | `move-target-date-${habit.id}` | Wrapping `<label htmlFor={`${rowId}-move-date-${habit.id}`}>` |
| 10 | `VisualSummary.tsx` | Heatmap filter `<select>` | `${summaryId}-heatmap-filter` | `heatmap-filter` | Wrapping `<label htmlFor={`${summaryId}-heatmap-filter`}>` |
| 11 | `MoodSection.tsx` | Check-in optional note `<input type="text">` | `${moodSectionId}-checkin-note` | `mood-checkin-note` | `<label className="sr-only" htmlFor={`${moodSectionId}-checkin-note`}>Optional mood note</label>` |
| 12 | `MoodSection.tsx` *(repeated entry)* | Inline mood score `<select>` | `${moodSectionId}-entry-${entry.id}-score` | `mood-entry-score-${entry.id}` | `<label className="sr-only" htmlFor={`${moodSectionId}-entry-${entry.id}-score`}>Updated mood score</label>` |
| 13 | `MoodSection.tsx` *(repeated entry)* | Inline mood note `<input type="text">` | `${moodSectionId}-entry-${entry.id}-note` | `mood-entry-note-${entry.id}` | `<label className="sr-only" htmlFor={`${moodSectionId}-entry-${entry.id}-note`}>Mood entry note</label>` |

- **Rationale:** `useId()` is already used in `HabitFormModal.tsx` (`titleId` / `${titleId}-note`) and guarantees uniqueness even when multiple instances mount concurrently (e.g., multiple `HabitRow` cards opening "Move day" at once, multiple `MoodEntry` cards, or multiple modals in tests). Including `habit.id` and `entry.id` on repeated-item controls makes rendered DOM IDs descriptive and traceable per item.
- **Alternative considered:** Static string IDs (e.g., `id="move-target-date"`). Rejected because repeated cards (`HabitRow`, `MoodSection` entry list) and multi-instance test mounts would emit duplicate DOM IDs.

### 2. Preserve Wrapping `<label>` Structure While Adding Explicit `htmlFor`

- **Decision:** Keep existing wrapping `<label className={...}>` elements around controls #1, #2, #4, #5, #6, #8, #9, and #10 and add `htmlFor={controlId}` matching each wrapped control's `id`.
- **Rationale:** Existing CSS Module selectors (`.field input[...]`, `.scheduleToggle label`, `.popoverLabel input`, `.filter select`) rely on the control being inside the `<label>` wrapper. Adding `htmlFor` explicitly associates `<label>` and control per HTML5 without duplicating entries in `control.labels` and requires zero CSS changes.
- **Alternative considered:** Splitting wrapping `<label>` elements into sibling `<label>` + control wrappers. Rejected because it would require rewriting CSS Module descendant selectors across multiple stylesheets for no functional gain.

### 3. Pair Compact Inline Controls with `.sr-only` `<label htmlFor>` Elements

- **Decision:** For the 4 controls that currently rely solely on `aria-label` (#7 `CategoryPicker` custom category input, #11 `MoodSection` check-in note input, #12 `MoodSection` inline score select, and #13 `MoodSection` inline entry note input), render `<label className="sr-only" htmlFor={controlId}>...</label>` with the exact existing accessible name text and remove the redundant `aria-label` attribute.
- **Rationale:** Global `.sr-only` already exists in `src/styles/global.css` (`position: absolute; width: 1px; height: 1px; ...`) and is already used by `VisualSummary.tsx`. Because `.sr-only` is `position: absolute`, it is out-of-flow inside the Flex containers (`.newCategoryRow`, `.noteSubmitRow`, `.inlineEditor`), introducing zero flex gap or layout shift while satisfying native `<label>`-to-control association checks.
- **Alternative considered:** Keeping standalone `aria-label` attributes without `<label>` elements. Rejected because browser accessibility/autofill audits and explicit `<label htmlFor>` requirements prefer real `<label>` associations where feasible.

## Risks / Trade-offs

- **Test query collision on `/name/i` inside `HabitFormModal`** → `src/test/helpers.ts` (`createHabitViaModal`) and `src/components/HabitFormModal.test.tsx` query `getByLabelText(/name/i)`. Keep the custom category label text strictly `"Custom category"` (never `"Custom category name"`) and preserve all existing label texts verbatim so existing queries resolve unambiguously to the Habit Name input.
- **Radio group behavior across multiple `HabitFormModal` instances** → Keeping `name="schedule"` shared between the two radio options inside each modal's `<form>` preserves native HTML radio group scoping per `<form>`, while giving each radio its own `useId()`-prefixed `id` and `<label htmlFor>`.
