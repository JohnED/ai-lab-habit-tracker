# Design

## Context

The Habit Tracker currently tracks migraines and standalone Sumatriptan doses inside `MigraineState` (`version: 1`, stored under `MIGRAINE_STORAGE_KEY` in `localStorage` and synced to Supabase tables `migraine_entries` and `sumatriptan_entries` via `src/storage/cloudRepository.ts` and `src/hooks/useCloudSync.ts`).

**Spec-to-Code Cross-Check:**
- `openspec/specs/migraine-tracking/spec.md`, `openspec/specs/data-backup-restore/spec.md`, and `openspec/specs/cloud-auth-sync/spec.md` align with the current codebase (`src/domain/migraine.ts`, `src/storage/migraineStorage.ts`, `src/domain/backup.ts`, `src/storage/cloudRepository.ts`, `supabase/migrations/20261222114702_initial_cloud_schema.sql`, and `supabase/migrations/20261222163000_hardening_and_extra_targets.sql`). No pre-existing spec-to-code drift was found in the migraine/medication subsystem.

See [proposal.md](./proposal.md) for motivation and capability scope, and `specs/*/spec.md` for behavioral requirements.

## Goals / Non-Goals

**Goals:**
- Generalize Sumatriptan-only tracking into an all-pain-medication catalog and intake tracker while preserving all existing migraine check-in, ongoing follow-up, and `Log Migraine` habit behavior.
- Keep all metric, streak, safety-alert, duplicate-ingredient, and migration logic pure and side-effect-free in `src/domain/`, using local `YYYY-MM-DD` date keys (`isDateKey`, `addDays`, `getDateRange`).
- Provide deterministic, idempotent `v1 → v2` migration across all four persistence layers (`src/domain/`, `localStorage`, JSON backup/restore, and Supabase Postgres).
- Ensure all safety flags, warnings, and duplicate-ingredient notices are strictly non-blocking and recalculate reactively on add, edit, delete, or backup restore.

**Non-Goals:**
- Automated scheduled noon/midnight or catch-up backup exports (manual JSON export/import + cloud sync remain the backup mechanism).
- Clinical dosage calculators or external drug-interaction APIs; ingredient-overlap checks operate strictly on locally stored structured active-ingredient tags.
- Altering `Log Migraine` habit completion rules (medication intakes continue not to auto-complete `Log Migraine`).

## Decisions

### 1. Domain Model & Deterministic Seeded Catalog (`src/domain/painMedications.ts`)

Keep pain-medication logic in a focused pure module `src/domain/painMedications.ts`, re-exported from `src/domain/habits.ts` and integrated into `MigraineState` (`version: 2`):

```ts
export type MedicationClass =
  | 'analgesic'
  | 'nsaid'
  | 'triptan'
  | 'opioid_analgesic_combo'
  | 'nsaid_opioid_combo'
  | 'other';

export interface ActiveIngredient {
  /** Canonical lowercase tag, e.g. 'paracetamol', 'codeine', 'ibuprofen', 'sumatriptan'. */
  tag: string;
  /** Display name, e.g. 'Paracetamol'. */
  name: string;
  /** Optional strength per tablet in mg (for display/context). */
  amountMg?: number;
}

export interface PainMedication {
  id: string;
  name: string;
  medicationClass: MedicationClass;
  /** Human-readable strength per tablet, e.g. '500mg', '30mg/500mg', '50mg / 100mg'. */
  strengthLabel: string;
  /** Optional quick-select dose presets in mg (used by Sumatriptan: [50, 100]). */
  dosePresetsMg?: number[];
  activeIngredients: ActiveIngredient[];
  /** Optional frequency guidance, e.g. 'As needed, max 2 days/week'. */
  defaultFrequency?: string;
  isSeeded?: boolean;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MedicationIntake {
  id: string;
  medicationId: string;
  /** Immutable snapshot of medication name at log time. */
  medicationName: string;
  /** Immutable snapshot of medication class at log time. */
  medicationClass: MedicationClass;
  /** Display strength snapshot (separate from numeric tabletsTaken), e.g. '500mg' or '30mg/500mg'. */
  strengthLabel: string;
  /** Optional per-tablet mg dose (populated for Sumatriptan 50/100 or single-ingredient mg doses). */
  doseMg?: number;
  /** Numeric tablet count taken (integer >= 1, default 1). */
  tabletsTaken: number;
  /** Snapshot of canonical lowercase active-ingredient tags at log time. */
  ingredientTags: string[];
  /** Local YYYY-MM-DD date. */
  date: DateKey;
  /** Local HH:MM time. */
  time: string;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CodeineAlertSettings {
  /** Optional local YYYY-MM-DD date until which the codeine streak warning is snoozed (inclusive). */
  snoozedUntil?: DateKey;
  /** Optional prescriber-directed plan note (trimmed, max 300 chars). */
  prescriberPlanNote?: string;
}

export interface MigraineState {
  version: 2;
  entries: MigraineEntry[];
  catalog: PainMedication[];
  intakes: MedicationIntake[];
  codeineAlert: CodeineAlertSettings;
}
```

**Deterministic Seeded Catalog IDs** (ensuring idempotent seeding and lossless v1 migration):
1. `med-paracetamol-500` — `Paracetamol 500mg` (`analgesic`, `strengthLabel: '500mg'`, ingredients: `[{ tag: 'paracetamol', name: 'Paracetamol', amountMg: 500 }]`)
2. `med-cocodamol-30-500` — `Co-codamol 30mg/500mg` (`opioid_analgesic_combo`, `strengthLabel: '30mg/500mg'`, ingredients: `[{ tag: 'codeine', name: 'Codeine', amountMg: 30 }, { tag: 'paracetamol', name: 'Paracetamol', amountMg: 500 }]`)
3. `med-ibuprofen-200` — `Ibuprofen 200mg` (`nsaid`, `strengthLabel: '200mg'`, ingredients: `[{ tag: 'ibuprofen', name: 'Ibuprofen', amountMg: 200 }]`)
4. `med-ibuprofen-codeine-200-12-8` — `Ibuprofen 200mg & Codeine 12.8mg` (`nsaid_opioid_combo`, `strengthLabel: '200mg / 12.8mg'`, ingredients: `[{ tag: 'ibuprofen', name: 'Ibuprofen', amountMg: 200 }, { tag: 'codeine', name: 'Codeine', amountMg: 12.8 }]`)
5. `med-sumatriptan` — `Sumatriptan` (`triptan`, `strengthLabel: '50mg / 100mg'`, `dosePresetsMg: [50, 100]`, ingredients: `[{ tag: 'sumatriptan', name: 'Sumatriptan' }]`)

**Rationale for Snapshots on `MedicationIntake`:** Storing `medicationName`, `medicationClass`, `strengthLabel`, and `ingredientTags` on each intake guarantees that editing, archiving, or deleting a catalog medication never corrupts historical logs, rolling 30-day rebound counts, Sumatriptan rules, or codeine streak detection.

### 2. Pure Rolling 30-Day Metrics, Safety Alerts & Ingredient-Overlap Helpers

All evaluators live in `src/domain/painMedications.ts` and accept `(intakes, today, codeineAlert?)`:

- **Rolling 30-Day Window**: `windowDates = getDateRange(addDays(today, -29), today)` (30 local calendar days inclusive; intakes with `date < windowStart || date > today` are excluded).
- **All-Medication Distinct Days (`distinctMedicationDays30d`)**: `new Set(windowIntakes.map((i) => i.date)).size`. Flag `reboundTenDayFlag` is `true` when `distinctMedicationDays30d >= 10`.
- **Sumatriptan Matching (`isSumatriptanIntake`)**: `intake.medicationName.trim().toLowerCase() === 'sumatriptan' || intake.ingredientTags.includes('sumatriptan')`.
- **Sumatriptan 7-Tablet Rolling Warning**: `sumatriptanTablets30d = sum(i.tabletsTaken for i in windowIntakes where isSumatriptanIntake(i))`. Warning `sumatriptanSevenTabletWarning` is `true` when `sumatriptanTablets30d >= 7` (never includes non-Sumatriptan tablets).
- **Consecutive-Day Streak Helper (`computeActiveConsecutiveDays`)**:
  - Given a `Set<DateKey>` of qualifying dates up to `today`, anchor at `today` if `dates.has(today)`, else anchor at `addDays(today, -1)` if `dates.has(addDays(today, -1))`, else `0`. Walk backwards `addDays(cursor, -1)` while present.
  - **Sumatriptan Consecutive-Day Flag**: `sumatriptanConsecutiveDays >= 2`.
  - **Codeine Consecutive-Day Warning**: Qualifying dates are dates with any intake where `intake.ingredientTags.includes('codeine')` (covering `Co-codamol 30mg/500mg`, `Ibuprofen 200mg & Codeine 12.8mg`, or any user-added codeine product). `codeineConsecutiveDays >= 3` activates the warning. `isCodeineWarningSnoozed` is `Boolean(codeineAlert?.snoozedUntil && today <= codeineAlert.snoozedUntil)`.
- **Same-Day Duplicate-Ingredient Overlap (`detectSameDayIngredientOverlaps(intakes, targetDate)`)**:
  - Filter intakes for `targetDate`. Map each canonical tag in `intake.ingredientTags` to the set of distinct medications (`medicationId` / `medicationName`) logged on `targetDate`.
  - For any tag shared by `>= 2` distinct medications on `targetDate`, return `{ tag, medicationNames }` (sorted deterministically).
- **30-Day Medication Trend Strip (`summarizeMedicationTrend30Days`)**:
  - For each date in the 30-day window, compute `{ date, intakeCount, totalTablets, medicationNames, sumatriptanMg, hasCodeine, hasOverlap, level }`.
  - `level`: `'none'` if `intakeCount === 0`; `'over-limit'` (`--danger`) if `sumatriptanMg > 200`; `'normal'` otherwise.

### 3. Schema Versioning & Idempotent Migration Across All 4 Layers

#### Layer 1: Domain Migration Helper (`migrateMigraineStateToV2`)
- Accepts unknown/v1/v2 state:
  - If `version === 1`: seeds the 5 default `PainMedication` items, maps each legacy `SumatriptanEntry` (`{ id, date, time, doseMg, createdAt, updatedAt }`) to a `MedicationIntake` with `id`, `medicationId: 'med-sumatriptan'`, `medicationName: 'Sumatriptan'`, `medicationClass: 'triptan'`, `strengthLabel: '${doseMg}mg'`, `doseMg`, `tabletsTaken: 1`, `ingredientTags: ['sumatriptan']`, `date`, `time`, `createdAt`, `updatedAt`, and sets `codeineAlert: {}`.
  - If `version === 2`: sanitizes `entries`, `catalog`, `intakes`, and `codeineAlert`; if `catalog` is empty and no user medications exist, ensures defaults are seeded.
  - Deduplicates by `id` so repeated execution is strictly idempotent.

#### Layer 2: `localStorage` (`src/storage/migraineStorage.ts`)
- Reads `MIGRAINE_STORAGE_KEY`. Accepts `version === 1` (migrates in-memory via `migrateMigraineStateToV2` and writes v2 on next save or immediately on migration) or `version === 2`.
- Validates every field with shared guards (`isRecord`, `isDateKey`, `isTimeKey`, `isValidIsoTimestamp`). Corrupted payloads fall back cleanly to an empty v2 state with the 5 seeded catalog items.

#### Layer 3: JSON Backup & Restore (`src/domain/backup.ts`, `src/storage/backupStorage.ts`)
- Bumps `BACKUP_SCHEMA_VERSION` from `1` to `2`.
- Exports `schemaVersion: 2` with `data.migraine` in `v2` format (`version: 2`, `entries`, `catalog`, `intakes`, `codeineAlert`).
- Imports both `schemaVersion === 1` and `schemaVersion === 2`:
  - `schemaVersion === 1`: validates v1 `data.migraine` (including legacy `medications: SumatriptanEntry[]`) and runs `migrateMigraineStateToV2` deterministically.
  - `schemaVersion === 2`: validates `catalog` (non-empty `id`, `name`, valid `medicationClass`, valid `activeIngredients` tags), `intakes` (non-empty `id`, valid `date`, `time`, `tabletsTaken >= 1` integer, non-empty `ingredientTags`, valid timestamps, no duplicate IDs), and `codeineAlert` (optional valid `snoozedUntil` `DateKey`, optional `prescriberPlanNote`).
  - Any other `schemaVersion` is rejected without modifying existing storage.

#### Layer 4: Supabase Postgres Migration & Cloud Sync (`supabase/migrations/`, `src/storage/cloudRepository.ts`, `src/hooks/useCloudSync.ts`)
- New migration `supabase/migrations/20261224190000_pain_medication_tracking.sql`:
  - **Table `public.pain_medications`**:
    - Columns: `user_id uuid not null default auth.uid() references auth.users(id) on delete cascade`, `id text not null check (length(trim(id)) > 0 and length(id) <= 100)`, `name text not null check (length(trim(name)) > 0 and length(name) <= 120)`, `medication_class text not null check (medication_class in ('analgesic','nsaid','triptan','opioid_analgesic_combo','nsaid_opioid_combo','other'))`, `strength_label text not null check (length(trim(strength_label)) > 0 and length(strength_label) <= 80)`, `dose_presets_mg jsonb check (dose_presets_mg is null or (jsonb_typeof(dose_presets_mg) = 'array' and octet_length(dose_presets_mg::text) <= 2048))`, `active_ingredients jsonb not null default '[]'::jsonb check (jsonb_typeof(active_ingredients) = 'array' and octet_length(active_ingredients::text) <= 4096)`, `default_frequency text check (default_frequency is null or length(default_frequency) <= 200)`, `is_seeded boolean not null default false`, `archived_at timestamptz`, `created_at timestamptz not null`, `updated_at timestamptz not null`, `primary key (user_id, id)`.
  - **Table `public.medication_intakes`**:
    - Columns: `user_id uuid not null default auth.uid() references auth.users(id) on delete cascade`, `id text not null check (length(trim(id)) > 0 and length(id) <= 100)`, `medication_id text not null check (length(trim(medication_id)) > 0 and length(medication_id) <= 100)`, `medication_name text not null check (length(trim(medication_name)) > 0 and length(medication_name) <= 120)`, `medication_class text not null check (medication_class in ('analgesic','nsaid','triptan','opioid_analgesic_combo','nsaid_opioid_combo','other'))`, `strength_label text not null check (length(trim(strength_label)) > 0 and length(strength_label) <= 80)`, `dose_mg smallint check (dose_mg is null or dose_mg > 0)`, `tablets_taken smallint not null default 1 check (tablets_taken >= 1 and tablets_taken <= 50)`, `ingredient_tags jsonb not null default '[]'::jsonb check (jsonb_typeof(ingredient_tags) = 'array' and octet_length(ingredient_tags::text) <= 2048)`, `date date not null`, `time text not null check (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')`, `note text check (note is null or length(note) <= 1000)`, `created_at timestamptz not null`, `updated_at timestamptz not null`, `primary key (user_id, id)`.
    - Index: `medication_intakes_user_date_idx on public.medication_intakes (user_id, date)`.
  - **Codeine Alert Columns on `public.user_preferences`**:
    - `alter table public.user_preferences add column if not exists codeine_alert_snoozed_until date;`
    - `alter table public.user_preferences add column if not exists codeine_prescriber_plan_note text check (codeine_prescriber_plan_note is null or length(codeine_prescriber_plan_note) <= 300);`
  - **Security, RLS, Triggers, Realtime**:
    - Enable RLS on `pain_medications` and `medication_intakes`; create owner-only policy `for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)`.
    - Explicitly `revoke all on table public.pain_medications, public.medication_intakes from anon;`.
    - Attach existing `set_updated_at` trigger to both tables.
    - Add both tables to `supabase_realtime` publication.
  - **Idempotent Data Backfill inside Migration**:
    - For every distinct `user_id` present in `public.sumatriptan_entries` (or `public.migraine_entries`), insert the 5 seeded `pain_medications` rows with `on conflict (user_id, id) do nothing`.
    - Copy every row from `public.sumatriptan_entries` into `public.medication_intakes` with `medication_id = 'med-sumatriptan'`, `medication_name = 'Sumatriptan'`, `medication_class = 'triptan'`, `strength_label = dose_mg::text || 'mg'`, `dose_mg = dose_mg`, `tablets_taken = 1`, `ingredient_tags = '["sumatriptan"]'::jsonb`, preserving `user_id`, `id`, `date`, `time`, `created_at`, `updated_at`, with `on conflict (user_id, id) do nothing`.
    - Retain `public.sumatriptan_entries` read-only/untouched in this migration as a safe rollback buffer (can be dropped in a future cleanup migration once verified in production).
  - **Transactional `replace_user_data` RPC**:
    - Extend `replace_user_data(payload jsonb)` to replace `pain_medications`, `medication_intakes`, and the two `user_preferences` codeine-alert columns atomically alongside all existing tables.
  - **Cloud Repository (`src/storage/cloudRepository.ts`)**:
    - Paginate `pain_medications` and `medication_intakes` with deterministic `.order('id').range(from, to)` (`CLOUD_FETCH_PAGE_SIZE = 500`).
    - Subscribe Realtime to `pain_medications` and `medication_intakes`.
    - Advance `lastSyncedRef` only for confirmed slices.

### 4. UI Architecture (`PainMedicationSection.tsx` & `VisualSummary.tsx`)

- Replace `SumatriptanSection.tsx` with `PainMedicationSection.tsx` (CSS Module using `src/styles/tokens.css` and `composes:` from `src/styles/shared.module.css`).
- **Quick-Log Form**:
  - Medication `<select>` (active non-archived catalog items).
  - Conditional dose preset buttons (`50mg` / `100mg`) when the selected medication defines `dosePresetsMg` (Sumatriptan), or editable strength display field pre-filled from `medication.strengthLabel`.
  - Numeric `Tablets` input (`type="number"`, `min={1}`, default `1`), explicitly separated from strength label.
  - Date choice toggles: `Today` (default), `Yesterday`, plus `Selected day (YYYY-MM-DD)` whenever the board's `selectedDate < today` (disabled/blocked when `selectedDate > today`).
  - Editable `Time` input (`HH:MM`, defaulted to current local time) and optional `Note` input.
- **Safety Alerts & Guidance Area (Non-Blocking)**:
  - Rolling 30-day summary pill: `X / 30 medication days` (aim `< 10 days`, ideally `<= 2 days/week`).
  - Active flags/warnings rendered as accessible `role="status"` / `role="alert"` banners with `--danger` / `--warning` tokens (WCAG AA contrast `>= 4.5:1`):
    1. 10+ distinct medication days rebound flag
    2. Sumatriptan 2+ consecutive days flag
    3. Sumatriptan 7+ tablets in 30 days warning
    4. Codeine 3+ consecutive days GP/pharmacist check-in warning (with inline controls to snooze until a date or save/edit a prescriber-directed plan note)
    5. Same-day duplicate-ingredient overlap notice(s)
  - Persistent informational note on elevated rebound-headache risk for combination analgesics (especially codeine products).
- **Catalog Manager Modal**: Uses `useDialogFocus`, supports adding custom medications (name, class, strength label, ingredient tags, optional frequency), editing existing items, archiving/restoring, and deleting.
- **30-Day Trend Strip (`VisualSummary.tsx`)**: Updated second strip (`Last 30 days pain medications`) showing every logged medication day across all medications, daily tablet/medication tooltip/aria-label, and `--danger` highlight when Sumatriptan exceeds `200mg`.

## Risks / Trade-offs

- **Risk: Custom medications entered without canonical ingredient tags could miss overlap/codeine checks.**
  - *Mitigation*: Catalog form provides quick-toggle checkboxes for common ingredient tags (`paracetamol`, `codeine`, `ibuprofen`, `sumatriptan`, `aspirin`, `caffeine`) plus custom lowercase tag input, normalized on save.
- **Risk: Legacy `sumatriptan_entries` table remains in Postgres alongside `medication_intakes`.**
  - *Mitigation*: Client reads and writes exclusively `pain_medications` and `medication_intakes` after migration; keeping `sumatriptan_entries` untouched provides a zero-risk rollback path and can be dropped in a later housekeeping migration.
- **Risk: Backup `schemaVersion` bump from `1` to `2` breaks older app versions importing newer backups.**
  - *Mitigation*: Single-user web app deployed atomically to Cloudflare Workers Static Assets; v2 app accepts both `schemaVersion: 1` and `schemaVersion: 2` seamlessly.
