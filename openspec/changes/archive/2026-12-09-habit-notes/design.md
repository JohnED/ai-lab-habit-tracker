# Design

## Context

See `proposal.md` for motivation and `specs/habit-notes/spec.md` for observable requirements. Habits are stored in `TrackerState.habits` (`src/domain/types.ts`) and persisted under `habit-tracker:v1` via `src/storage/localStorage.ts`. Habit creation and editing happen in `HabitFormModal`, and scheduled habits render as compact grid cards in `HabitRow`.

## Goals / Non-Goals

**Goals:**
- Keep the data model minimal and backward-compatible (`note?: string` on `Habit` and `HabitInput`).
- Make creating, editing, and deleting/clearing a note effortless inside `HabitFormModal` while keeping the compact 4-column `HabitRow` card clean and readable.
- Follow existing repo tokens (`tokens.css` / `shared.module.css`) and pure domain/storage boundaries.

**Non-Goals:**
- Multiple notes per habit, per-day/per-check-off journal entries, or rich-text/Markdown formatting.
- Inline editing directly on the habit card (editing happens in `HabitFormModal` to keep compact cards uncluttered).

## Decisions

### 1. Optional Trimmed `note?: string` on `Habit` and `HabitInput`
- **Choice**: Add `note?: string` to `Habit` and `HabitInput` in `src/domain/types.ts`. In `addHabit` and `updateHabit` (`src/domain/schedule.ts`), normalize via `normalizeOptionalNote(raw?: string): string | undefined` (`raw?.trim() || undefined`). When `undefined`, omit the `note` property on the stored `Habit` object (matching how `category` is cleared in `updateHabit`).
- **Rationale**: Single-string optional field enforces the "at most one optional text note" invariant structurally, treats whitespace-only edits as clearing the note, and requires zero migration for existing `habit-tracker:v1` payloads.

### 2. Storage Sanitization in `src/storage/localStorage.ts`
- **Choice**: In `sanitizeHabit`, accept `note` only when `typeof note === 'string'` and `note.trim()` is non-empty; otherwise omit `note`.
- **Rationale**: Consistent with `category` sanitization and degrades safely if storage contains malformed or empty values.

### 3. Form Input & Card Display
- **Choice**:
  - **`HabitFormModal`**: Add a `Note (optional)` `<textarea rows={2}>` bound to `note` state, plus a subtle `Clear note` link button (using `shared.module.css` `.btnLink`) shown when `note.trim()` is non-empty so users can delete/clear a note in one click or by clearing the text before clicking `Save`.
  - **`HabitRow`**: When `habit.note` is present, render `<p className={styles.note}>{habit.note}</p>` beneath the header/category badge, styled with `font-size: var(--text-sm)`, `color: var(--text-secondary)`, `white-space: pre-wrap`, and `overflow-wrap: anywhere` so short reminders wrap cleanly inside compact grid columns without overflowing.
- **Rationale**: Keeps the card readable in both light and dark themes and avoids adding extra popovers or inline form chrome to compact 4-column cards.

## Risks / Trade-offs

- **Very long notes in a 4-column compact card** → Mitigation: Allow clean word wrapping (`overflow-wrap: anywhere`) and soft `max-height` / `overflow-y: auto` (or natural wrap) so a long note never breaks grid alignment or pushes sibling columns horizontally.
