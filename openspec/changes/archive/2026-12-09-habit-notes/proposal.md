# Proposal

## Why

Users often want to attach brief context, reminders, or cues to a habit (for example, "Take after breakfast" or "5k easy pace") without cramming extra details into the habit title. Supporting a single optional text note per habit gives users a lightweight place to keep that context visible right on the habit card.

## What Changes

- Add an optional `note?: string` field to `Habit` and `HabitInput` in the domain model (normalized by trimming whitespace; blank notes are omitted/removed).
- Persist and sanitize `habit.note` in browser `localStorage` (`habit-tracker:v1`) with full backward compatibility for existing saved habits without notes.
- Add a `Note (optional)` textarea (with a quick `Clear note` action when a note is present) in `HabitFormModal` for creating, editing, and deleting a habit's note.
- Display the saved note cleanly on each habit card (`HabitRow`) when present, styled with existing design tokens so compact 4-column cards stay readable.

## Capabilities

### New Capabilities
- `habit-notes`: Single optional text note per habit with create, edit, delete/clear, card display, and `localStorage` persistence.

### Modified Capabilities
<!-- None: existing capabilities in `openspec/specs/` are unchanged. -->

## Impact

- **Domain (`src/domain/types.ts`, `src/domain/schedule.ts`)**: Add optional `note?: string` on `Habit` and `HabitInput`, normalize/trim note text in `addHabit` and `updateHabit`, and omit `note` when cleared/blank.
- **Storage (`src/storage/localStorage.ts`)**: Sanitize optional `note` in `sanitizeHabit` (trimming and dropping empty/non-string values) for backward-compatible `habit-tracker:v1` loading.
- **UI (`src/components/HabitFormModal.tsx`, `src/components/HabitFormModal.module.css`, `src/components/HabitRow.tsx`, `src/components/HabitRow.module.css`)**: Add optional note textarea + `Clear note` control in the modal and render the note on `HabitRow` using existing `--text-sm` / `--text-secondary` tokens.
- **Tests**: Unit tests in `src/domain/habits.test.ts` and `src/storage/localStorage.test.ts`, component tests in `src/components/HabitFormModal.test.tsx` and `src/components/DayBoard.test.tsx`, and end-to-end reload tests in `src/App.test.tsx`.
