# Tasks

## 1. Code Cleanups

- [x] 1.1 Update [src/components/BackupModal.tsx](../../../src/components/BackupModal.tsx) to replace `Migraine / Sumatriptan entries:` with accurate migraine/pain-medication counts (including `medicationCatalogCount`) and verify [src/components/BackupModal.test.tsx](../../../src/components/BackupModal.test.tsx) passes.
- [x] 1.2 Remove the unreachable `isSelectedFuture && effectiveDayChoice === 'selected'` branch (and unused `isSelectedFuture` variable) in [src/components/PainMedicationSection.tsx](../../../src/components/PainMedicationSection.tsx) and verify [src/components/PainMedicationSection.test.tsx](../../../src/components/PainMedicationSection.test.tsx) passes.

## 2. Spec Alignment & Validation

- [x] 2.1 Sync the 5 delta specs (`cloud-auth-sync`, `data-backup-restore`, `migraine-tracking`, `mood-tracking`, `stress-tracking`) and verify `openspec validate --all --strict` passes with zero errors.
- [x] 2.2 Run `npm run check` (`lint`, `format:check`, `typecheck`, `test`, `build`) and confirm all checks pass.
