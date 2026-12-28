# Proposal

## Why

A full spec-to-code drift review found two small code cleanups (a stale `Sumatriptan` label in the backup restore modal and an unreachable future-date branch in `PainMedicationSection.tsx`) and leftover wording in five specs that still refers to `Cloudflare Pages`, `Sumatriptan`-only tracking, or pre-Phase-2 `browser storage`. Aligning both removes drift before future changes build on outdated wording.

## What Changes

- **Code cleanups (behavior-preserving):**
  - Update [BackupModal.tsx](../../../src/components/BackupModal.tsx) to show `Pain medication entries:` (instead of `Migraine / Sumatriptan entries:`) and include `medicationCatalogCount` from `summarizeBackup()`.
  - Remove the unreachable `if (isSelectedFuture && effectiveDayChoice === 'selected')` branch in [PainMedicationSection.tsx](../../../src/components/PainMedicationSection.tsx) (`effectiveDayChoice` is never `'selected'` when `date > today`, so future dates remain blocked).
- **Spec wording alignment (no runtime behavior changes):**
  - `cloud-auth-sync`: Replace `Cloudflare Pages settings` with `Cloudflare Workers Static Assets settings`; note `public.sumatriptan_entries` as a deprecated read-only rollback buffer.
  - `migraine-tracking`: Rename `Two 30-Day Trend Maps for Migraines and Sumatriptan Intake` to `Two 30-Day Trend Maps for Migraines and Pain Medications`, point the `> 200mg` Sumatriptan rule to `pain-medication-tracking` as its single source of truth, replace leftover `Sumatriptan`-only wording inside check-in text, and refresh inline-note persistence wording (`Supabase Postgres` + `localStorage` read cache).
  - `data-backup-restore`: Update the `strictly client-side` scenario wording to clarify that parsing and validation run client-side while confirmed restores sync atomically to Supabase Postgres.
  - `mood-tracking` and `stress-tracking`: Update inline-note persistence phrasing from `browser storage` to `Supabase Postgres` + `localStorage` read cache.

## Capabilities

### New Capabilities
- None.

### Modified Capabilities
- `cloud-auth-sync`: Update `Cloudflare Pages` to `Cloudflare Workers Static Assets` and document legacy `sumatriptan_entries` as deprecated.
- `migraine-tracking`: Align leftover `Sumatriptan`-only phrasing inside migraine check-in text and inline-note persistence wording.
- `data-backup-restore`: Align client-side parsing vs Supabase restore phrasing.
- `mood-tracking`: Align inline-note persistence phrasing to Supabase Postgres + `localStorage` read cache.
- `stress-tracking`: Align inline-note persistence phrasing to Supabase Postgres + `localStorage` read cache.

## Spec Conflicts & Superseded Behavior

- No behavioral conflicts exist. This change only retires stale terminology (`Cloudflare Pages`, `Sumatriptan`-only labels, `browser storage`-only wording) and removes one unreachable code branch.

## Data Compatibility & Migration Impact

- **No schema or data migration required.** Zero changes to `localStorage`, JSON backup formats, or Supabase tables/RPCs.

## Impact

- Code: `src/components/BackupModal.tsx`, `src/components/BackupModal.test.tsx`, `src/components/PainMedicationSection.tsx`.
- Specs: `cloud-auth-sync`, `data-backup-restore`, `migraine-tracking`, `mood-tracking`, `stress-tracking`.
