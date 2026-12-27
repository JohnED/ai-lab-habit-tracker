# Proposal

## Why

`DateOverride` in `src/domain/types.ts` is currently a flat interface with a two-value `kind: 'skip' | 'add'` and five optional properties (`sourceDate`, `targetDate`, `isBonus`, `isUserSkip`, `useShield`). This allows impossible in-memory combinations—such as `{ kind: 'skip', isBonus: true }` or `{ kind: 'add', isUserSkip: true, useShield: true }`—even though the Postgres `habit_overrides_kind_consistency_chk` constraint already forbids them. At the same time, override validation is duplicated across `src/domain/backup.ts` (`validateOverride`) and `src/storage/localStorage.ts` (`sanitizeOverride`), and `src/storage/cloudRepository.ts` constructs flat override objects inline.

Refactoring `DateOverride` into a strict 4-variant discriminated union with a single shared boundary codec (`parseDateOverride` / `serializeDateOverride`) makes invalid override states unrepresentable in TypeScript and removes duplicated validation logic—while keeping the persisted wire format completely unchanged across `localStorage`, JSON backups, and Supabase Postgres (`habit_overrides`).

## What Changes

- Replace the flat `DateOverride` interface in `src/domain/types.ts` with a 4-variant discriminated union: `'moved-out'`, `'user-skip'`, `'moved-in'`, and `'bonus'`.
- Add a `RawDateOverride` wire interface and a shared boundary codec (`parseDateOverride` / `serializeDateOverride`) in `src/domain/overrides.ts` (or in `src/domain/schedule.ts` / dedicated domain module re-exported through `src/domain/habits.ts`).
- Update domain consumers (`src/domain/schedule.ts`, `src/domain/streaks.ts`, `src/domain/moodHabit.ts`, `src/domain/migraineHabit.ts`) and UI (`src/components/DayBoard.tsx`) to use exhaustive narrowing on the new union variants.
- Update persistence boundaries (`src/storage/localStorage.ts`, `src/domain/backup.ts`, `src/storage/cloudRepository.ts`) to decode through `parseDateOverride` and serialize through `serializeDateOverride` using the existing wire shape.
- Update in-memory test literals to the new union while leaving raw JSON compatibility fixtures untouched.

## Capabilities

### New Capabilities

None. This is a pure internal refactor with no new user-facing behavior. `skip_specs: true` is set in `.openspec.yaml`.

### Modified Capabilities

None. No spec-level requirements change.

## Spec Conflicts & Superseded Behavior

None. Existing requirements in `openspec/specs/` (`habit-tracking`, `data-backup-restore`, `cloud-auth-sync`, `mood-habit`, `migraine-habit`) describe observable scheduling, skipping, backup, and sync behaviors that remain identical. No requirements are modified or retired.

## Data Compatibility & Migration Impact

Zero schema or wire-format migrations are required:

- **`localStorage`**: Reads and writes the exact same `{ kind: 'skip' | 'add', sourceDate?, targetDate?, isBonus?, isUserSkip?, useShield? }` JSON objects via `parseDateOverride` on load and `serializeDateOverride` on save.
- **JSON backups**: Import validates the existing wire format via `parseDateOverride`; export serializes overrides via `serializeDateOverride` so exported backups remain byte-compatible with existing v1 backups.
- **Supabase Postgres (`habit_overrides`)**: No SQL migration, column change, or RLS change is needed. Existing rows and `habit_overrides_kind_consistency_chk` map 1:1 to `RawDateOverride`.

## Impact

- **Domain (`src/domain/`)**: `types.ts`, new codec module (re-exported via `habits.ts`), `schedule.ts`, `streaks.ts`, `moodHabit.ts`, `migraineHabit.ts`, `backup.ts`, and `habits.test.ts`.
- **Storage (`src/storage/`)**: `localStorage.ts`, `cloudRepository.ts`, `legacyImport.test.ts`, and `cloudRepository.test.ts`.
- **UI (`src/components/`)**: `DayBoard.tsx`.
- **Hooks (`src/hooks/`)**: `useHabitTracker.test.tsx`.
- **Database (`supabase/`)**: No changes.
