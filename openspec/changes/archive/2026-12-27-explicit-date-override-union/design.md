# Design

## Context

See `proposal.md` for motivation. Currently, `DateOverride` in `src/domain/types.ts` models four distinct domain concepts through a single flat interface:

1. A naturally scheduled occurrence moved to another date (`kind: 'skip'`, optional `targetDate`).
2. An everyday habit explicitly skipped by the user (`kind: 'skip'`, `isUserSkip: true`, optional `useShield: true`).
3. An occurrence moved in from another date (`kind: 'add'`, `isBonus: false`, optional `sourceDate`).
4. An ad hoc bonus occurrence (`kind: 'add'`, `isBonus: true`).

Validation is currently split across:
- `src/domain/backup.ts` (`validateOverride`, returning `Result<DateOverride>`)
- `src/storage/localStorage.ts` (`sanitizeOverride`, returning `DateOverride | null`)
- `src/storage/cloudRepository.ts` (inline row-to-override mapping, `toOverrideRows`, and `overridesEqual`)

Meanwhile, `supabase/migrations/20261222163000_hardening_and_extra_targets.sql` already enforces `habit_overrides_kind_consistency_chk`:
- `(kind = 'skip' and is_bonus is distinct from true and source_date is null)`
- `(kind = 'add' and is_user_skip is distinct from true and use_shield is distinct from true and target_date is null)`

A cross-check of `openspec/specs/` against `src/` found no spec-to-code drift affecting override behavior.

## Goals / Non-Goals

**Goals:**
- Make impossible override combinations unrepresentable in TypeScript via a 4-variant discriminated union.
- Centralize parsing and serialization in one pure domain codec shared by `localStorage`, JSON backup import/export, and Supabase row mapping.
- Preserve 100% wire-format compatibility across `localStorage`, JSON backups, and `habit_overrides`.
- Use exhaustive `switch` statements in domain and UI logic so future variants trigger compile-time errors.

**Non-Goals:**
- No changes to the `habit_overrides` table, SQL migrations, RLS policies, or `replace_user_data` RPC.
- No changes to `TrackerState.version` (remains `1`) or JSON backup schema version.
- No changes to observable scheduling, rescheduling, skipping, or Shield consumption behavior.

## Decisions

### 1. 4-Variant `DateOverride` Discriminated Union

Replace the flat `DateOverride` interface (and retire `OverrideKind` if unused externally) in `src/domain/types.ts` with:

```ts
export type DateOverride =
  | { kind: 'moved-out'; targetDate?: DateKey }
  | { kind: 'user-skip'; useShield?: boolean }
  | { kind: 'moved-in'; sourceDate?: DateKey }
  | { kind: 'bonus' };
```

Helper predicates (e.g., `isSkipOverride(o): o is Extract<DateOverride, { kind: 'moved-out' | 'user-skip' }>` and `isAddOverride(o): o is Extract<DateOverride, { kind: 'moved-in' | 'bonus' }>`) can be exported alongside the codec so callers such as `moodHabit.ts` and `migraineHabit.ts` do not repeat variant lists.

*Alternative considered:* Keeping `kind: 'skip' | 'add'` with nested flags (`skipReason`, `addReason`). Rejected because a flat 4-variant union gives direct single-level `switch (override.kind)` narrowing with zero redundant discriminants.

### 2. Wire Format (`RawDateOverride`) & Shared Boundary Codec

Define the persisted wire shape and codec in a focused domain module (e.g., `src/domain/overrides.ts`, re-exported through `src/domain/habits.ts`):

```ts
export interface RawDateOverride {
  kind: 'skip' | 'add';
  sourceDate?: DateKey;
  targetDate?: DateKey;
  isBonus?: boolean;
  isUserSkip?: boolean;
  useShield?: boolean;
}

export function parseDateOverride(value: unknown, key: string): Result<DateOverride>;
export function serializeDateOverride(override: DateOverride): RawDateOverride;
```

Mapping rules:
- **Decode (`parseDateOverride`)**:
  - Validates `isRecord(value)` and `value.kind === 'skip' || value.kind === 'add'`.
  - Validates `sourceDate` / `targetDate` (when defined) with `isDateKey`, and `isBonus` / `isUserSkip` / `useShield` (when defined) as booleans, returning `err(...)` with descriptive messages matching existing `backup.ts` conventions.
  - When `kind === 'skip'`:
    - If `value.isUserSkip === true` → `{ kind: 'user-skip', ...(value.useShield === true ? { useShield: true } : {}) }`.
    - Otherwise → `{ kind: 'moved-out', ...(isDateKey(value.targetDate) ? { targetDate: value.targetDate } : {}) }`.
  - When `kind === 'add'`:
    - If `value.isBonus === true` → `{ kind: 'bonus' }`.
    - Otherwise → `{ kind: 'moved-in', ...(isDateKey(value.sourceDate) ? { sourceDate: value.sourceDate } : {}) }`.
  - Rejects or normalizes conflicting fields consistently with `habit_overrides_kind_consistency_chk` (note: in strict mode, `backup.ts` reports validation errors for invalid field types; malformed legacy rows in `localStorage.ts` simply return `null` when `!parsed.ok`, matching existing tolerant loader behavior).
- **Encode (`serializeDateOverride`)**:
  - Exhaustive `switch (override.kind)`:
    - `'moved-out'` → `{ kind: 'skip', ...(override.targetDate ? { targetDate: override.targetDate } : {}) }`
    - `'user-skip'` → `{ kind: 'skip', isUserSkip: true, ...(override.useShield ? { useShield: true } : {}) }`
    - `'moved-in'` → `{ kind: 'add', isBonus: false, ...(override.sourceDate ? { sourceDate: override.sourceDate } : {}) }`
    - `'bonus'` → `{ kind: 'add', isBonus: true }`

*Alternative considered:* Keeping separate `validateOverride` and `sanitizeOverride` implementations. Rejected because duplicating the mapping risks drift between backup imports and `localStorage` hydration.

### 3. Exhaustive `switch` Updates in Domain & UI

- **`src/domain/schedule.ts`**:
  - `getScheduleReason`: Replace `if` chain with exhaustive `switch (override.kind)` returning `'moved-in'`, `'bonus'`, or `'skipped'` (for both `'moved-out'` and `'user-skip'`).
  - `applyAddOverride`: Check `nextOverrides[key]?.kind === 'moved-out' || nextOverrides[key]?.kind === 'user-skip'` (via `isSkipOverride`).
  - `rescheduleOccurrence`: Emit `{ kind: 'moved-out', targetDate }` and `{ kind: 'moved-in', sourceDate }`.
  - `addBonusOccurrence`: Emit `{ kind: 'bonus' }`.
  - `removeAddedOccurrence`: Check `isAddOverride(state.overrides[key])` (i.e., `'moved-in' | 'bonus'`).
  - `skipOccurrence`: Emit `{ kind: 'user-skip', ...(useShield ? { useShield: true } : {}) }`.
  - `unskipOccurrence`: Check `override?.kind === 'user-skip'`.
- **`src/domain/streaks.ts`**:
  - In `evaluateStreaksAndShields`, replace `if (override?.kind === 'skip' && override.isUserSkip)` with an exhaustive `switch (override?.kind)`: handle `'user-skip'` (`override.useShield` vs non-shield), and fall through to scheduled/not-scheduled evaluation for `'moved-out'`, `'moved-in'`, `'bonus'`, and `undefined`.
- **`src/domain/moodHabit.ts` & `src/domain/migraineHabit.ts`**:
  - Update system-habit cleanup loops from `override.kind === 'skip'` to `isSkipOverride(override)`.
- **`src/components/DayBoard.tsx`**:
  - Replace `override?.kind === 'skip' && override.isUserSkip` and `override?.kind === 'skip' && override.targetDate` checks with exhaustive `switch (override.kind)` helpers so skipped and moved-to labels are driven directly by `'user-skip'` and `'moved-out'`.

### 4. Persistence Boundary Updates

- **`src/storage/localStorage.ts`**:
  - Replace `sanitizeOverride` with `parseDateOverride(value, key)`: on `res.ok`, include `overrides[key] = res.value`; on failure, drop that invalid entry (preserving existing tolerant `localStorage` sanitization behavior).
  - In `saveTrackerState`, serialize `state.overrides` using `serializeDateOverride` so `localStorage` always stores `RawDateOverride` wire objects rather than internal union tags.
- **`src/domain/backup.ts`**:
  - Replace `validateOverride` with `parseDateOverride(value, key)` in `validateTrackerSection`, propagating `err(...)` on invalid entries.
  - On backup export (`createBackup` / serialization helper), map `tracker.overrides` through `serializeDateOverride` so exported JSON files preserve the v1 wire format.
- **`src/storage/cloudRepository.ts`**:
  - Decode `rows.overrides` using `parseDateOverride` constructed from each `HabitOverrideRow` (`kind`, `source_date`, `target_date`, `is_bonus`, `is_user_skip`, `use_shield`).
  - Encode rows in `toOverrideRows` using `serializeDateOverride(value)` mapped to snake_case columns (`source_date`, `target_date`, `is_bonus`, `is_user_skip`, `use_shield`).
  - Update `overridesEqual` to compare the 4-variant union exhaustively.

### 5. Test Strategy

- Add focused unit tests for `parseDateOverride` and `serializeDateOverride` covering all four variants, round-trip fidelity, optional fields, and malformed payloads.
- Update **in-memory** test literals and assertions (e.g., `src/hooks/useHabitTracker.test.tsx`, `src/storage/legacyImport.test.ts`, and any in-memory assertions in `src/domain/backup.test.ts`, `src/storage/localStorage.test.ts`, `src/storage/cloudRepository.test.ts`).
- Keep **raw JSON / wire-format compatibility tests** untouched so they continue proving legacy `localStorage`, JSON backup, and Supabase row payloads hydrate cleanly without data loss.

## Risks / Trade-offs

- **[Risk] Writing internal union tags (`'moved-out'`, `'user-skip'`, etc.) to `localStorage` or JSON backups by accident** → Mitigation: Always pass `state.overrides` through `serializeDateOverride` in `saveTrackerState` and backup export; keep raw wire-format compatibility tests asserting the serialized JSON shape (`kind: 'skip' | 'add'`).
- **[Risk] Dropping a legacy `localStorage` override that contains an extra harmless legacy flag** → Mitigation: `parseDateOverride` accepts the existing wire shape enforced by `backup.ts` and `habit_overrides_kind_consistency_chk`, ignoring irrelevant optional fields when they are not conflicting type errors, or explicitly testing legacy payloads in `localStorage.test.ts`.
- **[Risk] Missing a `skip` or `add` check in a domain helper** → Mitigation: TypeScript's typechecker will flag every remaining `override.kind === 'skip'` or `override.kind === 'add'` comparison once `DateOverride` is replaced.

## Migration Plan

No data migration or deployment coordination is required. Once merged and built, the new client reads existing `localStorage`, JSON backups, and Postgres rows directly and writes back the identical wire format. Rollback is a standard code revert with zero database impact.
