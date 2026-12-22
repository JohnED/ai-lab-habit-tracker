# Design

## Context

See [proposal.md](./proposal.md) for motivation and [specs/habit-tracking/spec.md](./specs/habit-tracking/spec.md) for behavioral requirements.

The habit tracker is a React + TypeScript + Vite SPA hosted on Cloudflare Workers Static Assets, organized into pure domain modules (`src/domain/` re-exported via `src/domain/habits.ts`), isolated persistence (`src/storage/` covering Supabase Postgres + Realtime sync via `cloudRepository.ts` and the browser `localStorage` read cache via `localStorage.ts`), reactive state hooks (`src/hooks/`), and CSS Modules styled with custom properties from `src/styles/tokens.css` and shared primitives from `src/styles/shared.module.css`.

### Spec-to-Code Cross-Check

Cross-checking all 17 baseline specs in `openspec/specs/` against `src/` surfaced two minor notes (neither blocks this change):

1. **`openspec/specs/habit-tracking/spec.md` vs `src/domain/types.ts` & `src/domain/migraineHabit.ts`:** Several older requirements and scenarios in `habit-tracking/spec.md` mention only the built-in `Mood Habit`, whereas the codebase maintains two always-active auto-tracked system habits (`Log Mood` and `Log Migraine`) guarded uniformly by `isSystemHabit(habit)`. Our delta spec explicitly covers both built-in system habits when excluding manual ad hoc `+` controls.
2. **`deleteHabit` own-property normalization (`src/domain/schedule.ts`):** When removing a habit leaves zero `extraTargets` entries, `deleteHabit` writes `{ extraTargets: undefined }` rather than omitting the property key (unlike `removeExtraSlot` and `removeAddedOccurrence`). Serialization strips `undefined`, so persisted JSON and cloud rows are unaffected.

*(Note: `data-backup-restore/spec.md` already covers both `stress` and `journal` alongside habits, mood, migraine/Sumatriptan, and preferences, matching `src/domain/backup.ts`.)*

## Goals / Non-Goals

**Goals:**
- Represent per-date ad hoc extra daily target counts cleanly in `TrackerState` (`version: 1`) without overloading schedule `overrides` or mutating recurring `habit.targetPerDay` / `habit.targetHistory`.
- Keep all target, slot, summary, heatmap, and streak/Shield computations pure, deterministic, and backwards-compatible with existing 2-argument `getHabitTargetOnDate(habit, date)` call sites.
- Render a slot-sized dashed circular `+` control next to check-off slots on scheduled standard habit cards only (no `−` button on the card face), and provide clean Edit-modal removal controls scoped to the selected date.
- Preserve 100% backwards compatibility with pre-existing `habit-tracker:v1` `localStorage` payloads, `v1` JSON backups (canonical and legacy raw `TrackerState`), and existing Supabase cloud accounts.

**Non-Goals:**
- Changing recurring `Times per day` editing semantics (`targetHistory` remains effective-date forward).
- Adding ad hoc manual slot controls to auto-tracked built-in system habits (`Log Mood` and `Log Migraine`).
- Adding a remove (`−`) button directly on habit cards (removal lives strictly inside the Edit Habit modal).
- Changing auth/RLS ownership scoping or bumping `TrackerState.version` or `BACKUP_SCHEMA_VERSION`.

## Decisions

### 1. Sparse Optional `extraTargets?: Record<string, number>` on `TrackerState` (`version: 1`)

- **Choice:** Add an optional sparse map to `TrackerState` in `src/domain/types.ts`:
  ```ts
  export interface TrackerState {
    version: 1;
    habits: Habit[];
    categories: string[];
    overrides: Record<string, DateOverride>;
    completions: Record<string, boolean[]>;
    shields?: ShieldLedger;
    /** Per-date ad hoc extra daily target counts (> 0), keyed by `${habitId}:${date}`. */
    extraTargets?: Record<string, number>;
  }
  ```
  Keys use `entryKey(habitId, date)` (`${habitId}:${date}`), matching `overrides`, `completions`, and `shields.protectedDays`. Values are positive integers (`>= 1`); whenever an entry's extra count returns to `0`, the key is deleted from `extraTargets`.
- **Rationale:** Keeping `extraTargets` separate from `DateOverride` keeps per-date target adjustments completely orthogonal to schedule status (`regular`, `moved-in`, `bonus`, `skipped`):
  - Regularly scheduled days keep `ScheduleReason === 'regular'` with zero `DateOverride` changes.
  - Everyday `skipOccurrence` / `unskipOccurrence` preserves any `extraTargets[key]` on that date in the same way `completions[key]` is preserved.
  - `rescheduleOccurrence` moves `extraTargets[sourceKey]` to `extraTargets[targetKey]` in lockstep with `completions[sourceKey]`.
  - `removeAddedOccurrence` deletes `extraTargets[key]` in lockstep with `completions[key]`.
  - `deleteHabit` strips all `extraTargets` keys where `belongsToHabit(key, habitId)` is true.
  - Optional typing mirrors `shields?: ShieldLedger`, keeping existing `TrackerState` test fixtures compiling cleanly and mapping directly to the normalized Postgres table `public.habit_extra_targets` (`user_id`, `habit_id`, `date`, `extra_count >= 1`, `updated_at`; primary key `(user_id, habit_id, date)`; FK `(user_id, habit_id)` referencing `public.habits(user_id, id)` on delete cascade; RLS `(select auth.uid()) = user_id`; `anon` revoked; `set_updated_at` trigger; published to `supabase_realtime`).
- **Alternative considered:** Adding `extraTarget?: number` onto `DateOverride`. Rejected because regularly scheduled days have no `DateOverride` entry, forcing a third `OverrideKind` and fragile special-casing across `getScheduleReason`, `skipOccurrence`, `unskipOccurrence`, and `rescheduleOccurrence`.

### 2. Pure Domain Target Selectors and Slot Transitions (`src/domain/schedule.ts`, `summary.ts`, `streaks.ts`)

- **Choice:**
  - Split target resolution cleanly in `src/domain/schedule.ts`:
    - `getHabitBaseTargetOnDate(habit: Habit, date: DateKey): number` — resolves recurring target from `habit.targetHistory` / `habit.targetPerDay`.
    - `getHabitExtraTargetOnDate(habit: Pick<Habit, 'id' | 'systemKind'>, date: DateKey, extraTargets?: Record<string, number>): number` — returns `0` for built-in system habits or missing/invalid keys, otherwise the stored positive integer.
    - `getHabitTargetOnDate(habit: Habit, date: DateKey, extraTargets?: Record<string, number>): number` — returns `getHabitBaseTargetOnDate(habit, date) + getHabitExtraTargetOnDate(habit, date, extraTargets)`.
  - Pass `state.extraTargets` at all four state-aware call sites: `getHabitSlots` (`schedule.ts`), `summarizeHabitsOnDate` (`summary.ts`), `evaluateStreaksAndShields` (`streaks.ts`), and `DayBoard.tsx`. Existing 2-argument callers (`moodHabit.ts`, `migraineHabit.ts`, existing tests) continue working unchanged.
  - Add pure transitions returning `StateResult` with verb stems aligned across domain, hook, and component props (`addExtraSlot` / `onAddExtraSlot`, `removeExtraSlot` / `onRemoveExtraSlot`):
    - `addExtraSlot(state, habitId, date): StateResult`: validates that `habit` exists, `!isSystemHabit(habit)`, `isDateKey(date)`, and `isHabitScheduledOnDate(habit, date, state.overrides)`; increments `extraTargets[key]` by `+1` without modifying `completions`, `targetPerDay`, or `targetHistory`.
    - `removeExtraSlot(state, habitId, date, count = 1): StateResult`: validates `habit` exists, `!isSystemHabit(habit)`, `isDateKey(date)`, positive integer `count`, and `currentExtra > 0`. Decrements `extraTargets[key]` by `Math.min(count, currentExtra)` (deleting the key at `0`).
    - **Completion-array synchronization on removal:** Because `getHabitSlots` returns `[...existing]` whenever `existing.length >= target` (to preserve historic completions after lowering recurring `targetPerDay`), removing an ad hoc extra slot on `date` when `existing = state.completions[key]` has `existing.length <= prevEffectiveTarget` slices `existing` to `nextEffectiveTarget` so the removed ad hoc slot disappears immediately from the card. When `existing.length > prevEffectiveTarget` (historic surplus from a prior higher recurring target), those pre-existing surplus completions are preserved untouched.
  - In `ensureMoodHabit` (`src/domain/moodHabit.ts`) and `ensureMigraineHabit` (`src/domain/migraineHabit.ts`), strip any stray `extraTargets` keys belonging to built-in system habits.
  - Re-export `getHabitBaseTargetOnDate`, `getHabitExtraTargetOnDate`, `addExtraSlot`, and `removeExtraSlot` from `src/domain/habits.ts`.
- **Rationale:** Centralizes all validation, target arithmetic, and completion-trimming edge cases inside pure domain functions so UI and hooks remain thin and deterministic.

### 3. Card Face Dashed `+` Circle (`HabitRow`) and Edit-Modal Removal UX (`HabitFormModal`)

- **Choice:**
  - **`HabitRow.tsx` & `HabitRow.module.css`:** Inside `.slots` immediately after `slots.map(...)`, render:
    ```tsx
    {!systemHabit && onAddExtraSlot && (
      <button
        type="button"
        className={styles.addSlot}
        aria-label={`Add extra time for ${habit.name} on ${formatDisplayDate(date)}`}
        title="Add an extra time for this day only"
        onClick={onAddExtraSlot}
      >
        +
      </button>
    )}
    ```
    Style `.addSlot` using exclusively `src/styles/tokens.css` variables (`width: var(--size-slot)`, `height: var(--size-slot)`, `border-radius: var(--radius-pill)`, `border: 2px dashed var(--border-strong)`, `color: var(--text-secondary)`, hover/focus `border-color: var(--accent-primary)`, `color: var(--accent-primary)`, `background: var(--accent-soft)`). Keep `.addSlot` enabled on future dates (`slotsDisabled === true`) as a planning action while `.slot` checkboxes stay disabled. Do NOT render a `−` button on `HabitRow`. `DayBoard.handleAddExtraSlot` wraps `onAddExtraSlot` and surfaces any failure `Result` error via its `role="alert"` banner (`bonusError`).
  - **`HabitFormModal.tsx`, `HabitFormModal.module.css`, & `App.tsx`:** In edit mode, pass `date`, `baseTargetOnDate`, `extraSlotsOnDate`, and `onRemoveExtraSlot` from `App.tsx`. When `isEdit && habit && !systemHabit && (extraSlotsOnDate > 0 || removedInModal)` is true, render a compact section directly below the `Times per day` field showing:
    - Active count for `formatDisplayDate(date)` (e.g., `+2 ad hoc extra times for Sat, Dec 12 (4 total)`),
    - `Remove 1 extra time` button calling `onRemoveExtraSlot(1)`, and `Remove all extra times` button calling `onRemoveExtraSlot(extraSlotsOnDate)` when `extraSlotsOnDate > 1`,
    - A `role="status"` confirmation line once all ad hoc extra times for that date have been removed during the open edit session.
    Actions commit live through `useHabitTracker` (mirroring `LifecycleControls` and `CategoryPicker`'s `Add category` inside `HabitFormModal`) without mutating recurring `Times per day` (`targetHistory`) unless the user explicitly edits and saves the `Times per day` input.
- **Rationale:** Matches Product Owner direction (dashed `+` only on the card face; removal via `Edit`), avoids accidental removals on compact cards, preserves `habit-board-layout` wrapping, and introduces zero raw form inputs so `form-accessibility` (`assertAllDocumentFormFieldsValid`) remains intact.

### 4. Schema Versioning, Default Fallbacks, Storage Sanitization, and Backup Compatibility

- **Choice:**
  - **Primary storage (`STORAGE_KEY = 'habit-tracker:v1'`, `TrackerState.version = 1`):**
    - No version bump required; `extraTargets` is optional in serialized JSON.
    - Missing or non-object `extraTargets` defaults deterministically to `{}` (omitted when empty).
    - Add `sanitizeExtraTargets(rawExtraTargets, belongs, systemHabitIds)` in `src/storage/localStorage.ts` (`parseTrackerState`) keeping only keys matching an existing non-system habit ID + valid local `YYYY-MM-DD` suffix with positive integer values `>= 1`, defensively dropping malformed, negative, zero, non-integer, or orphaned entries without affecting existing habits, completions, overrides, or Shields.
  - **JSON backup & restore (`BACKUP_SCHEMA_VERSION = 1` in `src/domain/backup.ts`):**
    - `raw.extraTargets` inside `validateTrackerSection` is optional (`undefined` -> deterministic empty default so all pre-existing `v1` backups and legacy raw `TrackerState` `v1` snapshots import idempotently with zero data loss).
    - When `raw.extraTargets !== undefined`, validate that it is a plain object, every key passes `parseHabitDateKey(key, seenIds, 'extraTargets')`, no key targets a built-in system habit, and every value is a non-negative integer (storing `> 0` entries and rejecting negative, non-integer, dangling, or system-habit entries with descriptive `err(...)`).
    - `buildBackupPayload` and `applyBackupToStorage` (`src/storage/backupStorage.ts`) serialize and restore `TrackerState` verbatim, automatically carrying `extraTargets` across export/import round-trips.
  - **Cloud persistence & sync (`supabase/migrations/20261222163000_hardening_and_extra_targets.sql`, `src/storage/cloudRepository.ts`):**
    - `fetchAll()` reads `public.habit_extra_targets` with deterministic PK pagination (`CLOUD_FETCH_PAGE_SIZE = 500`, ordered by `habit_id, date`).
    - `upsertAll()` and `syncTracker()` upsert changed/added rows and remove deleted keys via batched composite-key deletes by date (`deleteCompositeKeysBatched`).
    - `replaceAll()` includes `extra_targets` inside the payload passed to the transactional `public.replace_user_data(payload jsonb)` RPC (`security invoker`, `set search_path = ''`).
- **Rationale:** Satisfies the Data Compatibility & Integrity Invariant across both cloud and local cache while keeping all persistence isolated behind `src/storage/`.

## Risks / Trade-offs

- **Stale slot array length after removing an ad hoc slot** -> Mitigation: `removeExtraSlot` trims `state.completions[key]` down to `nextEffectiveTarget` whenever `existing.length <= prevEffectiveTarget`, while preserving historic surplus slots (`existing.length > prevEffectiveTarget`) created by prior recurring target decreases.
- **Users clicking `Edit` on a past/current date and confusing single-day extra times with recurring `Times per day`** -> Mitigation: Clearly label the Edit-modal section with the selected formatted date (`Ad hoc extra times for <Date> (this day only)`) and keep the recurring `Times per day` input seeded from `habit.targetPerDay` so removing ad hoc extra slots never alters `targetHistory`.
- **Compact card wrapping when many ad hoc slots are added** -> Mitigation: `.slots` already uses `display: flex; flex-wrap: wrap; gap: 6px;`, and `.addSlot` shares `var(--size-slot)` (`32px`) so added slots and `+` wrap cleanly inside narrow grid columns.

## Migration Plan

Cloud schema migration `supabase/migrations/20261222163000_hardening_and_extra_targets.sql` creates `public.habit_extra_targets` and updates `public.replace_user_data(jsonb)` (applied to production `journal` prior to deploying the frontend). No client-side boot migration script or version bump is required: existing cloud accounts start with an empty `habit_extra_targets` table, and existing `habit-tracker:v1` local payloads and `v1` JSON backups omit `extraTargets` and load identically to `{ extraTargets: undefined }` (`0` extra slots on every date).
