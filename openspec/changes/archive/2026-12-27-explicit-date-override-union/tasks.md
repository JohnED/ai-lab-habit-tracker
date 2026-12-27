# Tasks

## 1. Boundary Codec & Types

- [x] 1.1 Replace the flat `DateOverride` interface in `src/domain/types.ts` with the 4-variant discriminated union (`moved-out`, `user-skip`, `moved-in`, `bonus`) and confirm `npm run typecheck` pinpoints all remaining legacy `kind: 'skip' | 'add'` call sites.
- [x] 1.2 Add `RawDateOverride`, `parseDateOverride`, `serializeDateOverride`, and `isSkipOverride` / `isAddOverride` helpers in `src/domain/overrides.ts` (re-exported via `src/domain/habits.ts`) and verify round-trip and malformed-input handling with unit tests in `src/domain/overrides.test.ts`.

## 2. Domain & UI Consumers

- [x] 2.1 Update `src/domain/schedule.ts` (`getScheduleReason`, `applyAddOverride`, `rescheduleOccurrence`, `addBonusOccurrence`, `removeAddedOccurrence`, `skipOccurrence`, `unskipOccurrence`) to use exhaustive `switch` statements and the new union variants; verify `src/domain/habits.test.ts` passes.
- [x] 2.2 Update `src/domain/streaks.ts` (`evaluateStreaksAndShields`), `src/domain/moodHabit.ts`, and `src/domain/migraineHabit.ts` to narrow on the new union variants / `isSkipOverride`; verify streak, Shield, and system-habit tests pass.
- [x] 2.3 Update `src/components/DayBoard.tsx` to use exhaustive `switch` narrowing on `override.kind` for skipped and moved-to rendering; verify TypeScript compiles cleanly with no unreachable or legacy checks.

## 3. Persistence Boundaries

- [x] 3.1 Update `src/storage/localStorage.ts` to decode via `parseDateOverride` in `parseTrackerState` (dropping invalid entries) and serialize via `serializeDateOverride` in `saveTrackerState`; verify raw wire-format JSON tests in `src/storage/localStorage.test.ts` pass.
- [x] 3.2 Update `src/domain/backup.ts` to validate overrides via `parseDateOverride` on import and serialize via `serializeDateOverride` on export; verify raw JSON backup compatibility tests in `src/domain/backup.test.ts` pass.
- [x] 3.3 Update `src/storage/cloudRepository.ts` to decode `habit_overrides` rows via `parseDateOverride`, encode via `serializeDateOverride` in `toOverrideRows`, and compare union variants exhaustively in `overridesEqual`; verify mocked Supabase tests in `src/storage/cloudRepository.test.ts` pass.

## 4. Test Literals & Final Verification

- [x] 4.1 Update in-memory test literals and assertions (`src/hooks/useHabitTracker.test.tsx`, `src/storage/legacyImport.test.ts`, and any in-memory assertions in domain/storage tests) to use the new union while leaving raw JSON wire-format compatibility fixtures untouched; verify hydration against realistic legacy and malformed payloads passes.
- [x] 4.2 Run `npm run check` (`lint`, `format:check`, `typecheck`, `test`, `build`) and `openspec validate --all --strict`, confirming all checks and validations pass with zero errors.
