# Proposal

## Why

To prevent medication-overuse (rebound) headaches, the clinically critical metric is the total number of distinct medication days across **all** acute pain medications in a rolling 30-day window (staying below 10 days, ideally no more than 2 days per week), rather than tracking Sumatriptan in isolation. Generalizing the Sumatriptan-only tracker into an all-pain-medication tracker with structured active-ingredient metadata, seeded everyday medications, duplicate-ingredient notices, and a dedicated codeine consecutive-day warning gives the user complete rebound-headache visibility without losing any existing Sumatriptan history.

## What Changes

- **Generalized Pain Medication Catalog & Seeded Defaults**: Replace the Sumatriptan-only recorder with a customizable catalog supporting adding, editing, archiving/restoring, and deleting any acute pain medication (name, medication type/class, strength display label, structured active ingredients with canonical ingredient tags, default frequency guidance). Seed five defaults on first load/migration:
  - `Paracetamol 500mg` (Analgesic; `paracetamol` 500 mg)
  - `Co-codamol 30mg/500mg` (Opioid/analgesic combo; `codeine` 30 mg + `paracetamol` 500 mg)
  - `Ibuprofen 200mg` (NSAID; `ibuprofen` 200 mg)
  - `Ibuprofen 200mg & Codeine 12.8mg` (NSAID/opioid combo; `ibuprofen` 200 mg + `codeine` 12.8 mg)
  - `Sumatriptan` (Triptan; `sumatriptan`, preserving existing 50 mg / 100 mg dose presets and rules)
- **Structured Medication Intake Logging**: Log any catalog medication with medication reference, immutable dose/strength snapshot, numeric `tabletsTaken` (default `1`, separate from strength label), local `YYYY-MM-DD` date (`Today` / `Yesterday` quick toggles plus backfilling on the currently selected past date, blocking future dates), local `HH:MM` time, and optional note, with unrestricted editing and deletion.
- **Rolling 30-Day Rebound Metrics & Non-Blocking Safety Alerts**: Compute pure domain metrics and non-blocking, reactive alerts on every add, edit, delete, or backup restore:
  - **Flag**: Sumatriptan taken on 2 or more consecutive local calendar days (matched case-insensitively on `"Sumatriptan"`).
  - **Flag**: 10 or more distinct medication days across **all** pain medications in the rolling 30-day window (`today` + prior 29 local calendar days), deduplicating multiple tablets or medications on the same day as 1 day.
  - **Warning**: 7 or more Sumatriptan tablets taken in the rolling 30-day window (strictly scoped to Sumatriptan, never combined with analgesics/codeine).
  - **Warning/Flag (Codeine)**: Any medication tagged `codeine` (including mixed products such as Co-codamol and Ibuprofen & Codeine) logged on 3 or more consecutive local calendar days triggers a non-blocking GP/pharmacist check-in prompt, with an optional snooze or prescriber-directed plan note.
  - **Duplicate-Ingredient Notice**: Non-blocking same-day warning when overlapping active ingredients (e.g., `paracetamol` across Paracetamol 500mg + Co-codamol, or `ibuprofen` across Ibuprofen 200mg + Ibuprofen & Codeine) are logged on the same local date.
  - **Informational Note**: Persistent, accessible guidance noting that combination analgesics (especially codeine products) carry elevated rebound-headache risk.
  - Preserve the existing Sumatriptan `> 200mg` daily maximum indicator on the 30-day trend strip while expanding the strip to reflect all pain-medication days.
- **Full 4-Layer Persistence & Schema Migration**: Upgrade local storage (`MigraineState` `version: 2`), JSON backup/restore (`schemaVersion: 2`, keeping manual JSON export/import without scheduled auto-backups), and Supabase Postgres tables (`pain_medications`, `medication_intakes`, plus codeine-alert preference fields) with RLS, Realtime sync, and an updated `replace_user_data` RPC, migrating existing Sumatriptan records idempotently without data loss.

## Capabilities

### New Capabilities
- `pain-medication-tracking`: Generalized pain medication catalog with seeded defaults and active-ingredient metadata, structured intake logging, rolling 30-day rebound-headache metrics, Sumatriptan/codeine/duplicate-ingredient non-blocking safety alerts, and 30-day all-medication trend visualization.

### Modified Capabilities
- `migraine-tracking`: Replace the Sumatriptan-only recorder requirement with delegation to `pain-medication-tracking`, update the second 30-day trend strip requirement to cover all pain medications (retaining Sumatriptan `> 200mg` highlighting), and update persistence references to include generalized medication tables.
- `data-backup-restore`: Bump backup `schemaVersion` to `2` to include the pain medication catalog, generalized medication intakes, and codeine-alert settings while preserving backwards-compatible idempotent import of v1 backups containing legacy Sumatriptan records.
- `cloud-auth-sync`: Extend normalized Supabase Postgres persistence, RLS, Realtime subscriptions, legacy browser import, and atomic restore to `pain_medications` and `medication_intakes` alongside an idempotent migration from `sumatriptan_entries`.

## Spec Conflicts & Superseded Behavior

- **`migraine-tracking` — "Separate Sumatriptan Recording with Today/Yesterday Toggle and Editable Time"**: Superseded by `pain-medication-tracking`. The recorder now supports any catalog medication (not only Sumatriptan `50mg`/`100mg`) and allows logging on the currently selected past date in addition to `Today`/`Yesterday` quick toggles, while preserving `50mg`/`100mg` quick dose presets for Sumatriptan and keeping migraine check-in forms free of medication controls.
- **`migraine-tracking` — "Two 30-Day Trend Maps for Migraines and Sumatriptan Intake"**: Modified so the second 30-day trend strip visualizes all pain-medication days (distinct medication days, tablet counts, and safety-flag context) while preserving the reddish `--danger` warning highlight whenever Sumatriptan exceeds `200mg` in a day.
- **`data-backup-restore` — `schemaVersion: 1` export**: Superseded by `schemaVersion: 2` on export; v1 backup files remain fully accepted and deterministically migrated on import.
- **`cloud-auth-sync` — `sumatriptan_entries` table**: Superseded by `pain_medications` and `medication_intakes` tables; existing `sumatriptan_entries` rows are migrated idempotently into `medication_intakes` linked to the seeded `Sumatriptan` catalog item.

## Data Compatibility & Migration Impact

- **Schema migration required (automatic, deterministic, and idempotent across all layers)**:
  - **Local storage (`MigraineState`)**: Bumps `version` from `1` to `2`. Loading a `v1` payload seeds the 5 default catalog medications and deterministically transforms every legacy `SumatriptanEntry` (`{ id, date, time, doseMg, createdAt, updatedAt }`) into a `MedicationIntake` referencing the seeded `Sumatriptan` catalog item with `strengthLabel: "${doseMg}mg"`, `doseMg`, `tabletsTaken: 1`, and identical `id`, `date`, `time`, `createdAt`, and `updatedAt`. Running migration repeatedly produces identical output with zero duplicates or data loss.
  - **JSON Backup (`BackupPayload`)**: Bumps `schemaVersion` from `1` to `2`. Importing a `v1` backup migrates `data.migraine.medications` through the same deterministic domain migration helper; importing a `v2` backup restores the full catalog, intakes, and alert settings losslessly.
  - **Supabase Postgres**: A new migration creates `public.pain_medications` and `public.medication_intakes` (plus codeine-alert preference columns on `public.user_preferences`), backfills existing `public.sumatriptan_entries` rows per user idempotently (`ON CONFLICT DO NOTHING`) alongside seeded catalog entries, updates `replace_user_data`, and preserves existing migraine entries and all other tracker tables untouched.

## Impact

- **Domain (`src/domain/`)**: New pure medication module (`src/domain/painMedications.ts` or extended `src/domain/migraine.ts`, re-exported via `src/domain/habits.ts`) for catalog CRUD, intake CRUD, idempotent v1→v2 migration, rolling 30-day metrics, safety flags, and duplicate-ingredient detection; updated `src/domain/backup.ts`.
- **Storage & Sync (`src/storage/`, `supabase/migrations/`)**: Updated `src/storage/migraineStorage.ts`, `src/storage/backupStorage.ts`, `src/storage/cloudRepository.ts`, `src/storage/legacyImport.ts`, and a new SQL migration in `supabase/migrations/`.
- **Hooks & UI (`src/hooks/`, `src/components/`)**: Extended `src/hooks/useMigraineTracker.ts` and `src/hooks/useCloudSync.ts`; replaced/expanded `SumatriptanSection.tsx` into a generalized `PainMedicationSection.tsx` (catalog management modal/drawer, intake logger, safety alert banners, duplicate-ingredient notices, codeine snooze/plan note); updated `VisualSummary.tsx` and `BackupModal.tsx`.
- **Tests**: Unit and component tests covering seeded catalog, mixed-medication 10-day rolling deduplication, codeine 3-day consecutive warning across mixed codeine products, duplicate-ingredient overlap warnings, Sumatriptan 2-day/7-tablet/200mg rules, v1→v2 idempotent migration, deletion recalculation, backup round-trips, and mocked Supabase sync.
