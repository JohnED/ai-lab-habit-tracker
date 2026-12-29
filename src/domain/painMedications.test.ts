import { describe, expect, it } from 'vitest';
import {
  addPainMedication,
  archivePainMedication,
  createEmptyMigraineState,
  deleteMedicationIntake,
  deletePainMedication,
  describeMedicationDay,
  detectSameDayIngredientOverlaps,
  evaluatePainMedicationSafety,
  getDailyMedicationSummary,
  getMedicationTrendDays,
  logMedicationIntake,
  migrateMigraineStateToV2,
  restorePainMedication,
  SEEDED_PAIN_MEDICATIONS,
  SEEDED_SUMATRIPTAN_ID,
  updateCodeineAlertSettings,
  updateMedicationIntake,
  updatePainMedication,
  type MigraineStateV1,
} from './habits';

const TODAY = '2026-12-24';
const NOW = new Date('2026-12-24T12:00:00.000Z');

describe('painMedications domain', () => {
  it('seeds all 5 default medications with structured active-ingredient metadata', () => {
    const state = createEmptyMigraineState();
    expect(state.version).toBe(2);
    expect(state.catalog.map((m) => m.name)).toEqual([
      'Paracetamol 500mg',
      'Co-codamol 30mg/500mg',
      'Ibuprofen 200mg',
      'Ibuprofen 200mg & Codeine 12.8mg',
      'Sumatriptan',
    ]);
    const cocodamol = state.catalog.find((m) => m.id === 'med-cocodamol-30-500');
    expect(cocodamol?.activeIngredients).toEqual([
      { tag: 'codeine', name: 'Codeine', amountMg: 30 },
      { tag: 'paracetamol', name: 'Paracetamol', amountMg: 500 },
    ]);
    const ibuprofenCodeine = state.catalog.find((m) => m.id === 'med-ibuprofen-codeine-200-12-8');
    expect(ibuprofenCodeine?.activeIngredients).toEqual([
      { tag: 'ibuprofen', name: 'Ibuprofen', amountMg: 200 },
      { tag: 'codeine', name: 'Codeine', amountMg: 12.8 },
    ]);
    const sumatriptan = state.catalog.find((m) => m.id === SEEDED_SUMATRIPTAN_ID);
    expect(sumatriptan?.dosePresetsMg).toEqual([50, 100]);
    expect(SEEDED_PAIN_MEDICATIONS).toHaveLength(5);
  });

  it('supports adding, editing, archiving, restoring, and deleting catalog items while preserving intake snapshots', () => {
    let state = createEmptyMigraineState();
    const added = addPainMedication(
      state,
      {
        name: 'Naproxen 250mg',
        medicationClass: 'nsaid',
        strengthLabel: '250mg',
        activeIngredients: [{ tag: 'naproxen', name: 'Naproxen', amountMg: 250 }],
        defaultFrequency: 'With food',
      },
      NOW,
      'med-naproxen'
    );
    expect(added.result.ok).toBe(true);
    state = added.state;

    const logged = logMedicationIntake(
      state,
      { medicationId: 'med-naproxen', date: TODAY, time: '09:00', note: 'Morning dose' },
      TODAY,
      NOW,
      'intake-1'
    );
    expect(logged.result.ok).toBe(true);
    if (!logged.result.ok) return;
    expect(logged.result.value.tabletsTaken).toBe(1);
    expect(logged.result.value.strengthLabel).toBe('250mg');
    state = logged.state;

    const edited = updatePainMedication(
      state,
      'med-naproxen',
      {
        name: 'Naproxen 500mg',
        medicationClass: 'nsaid',
        strengthLabel: '500mg',
        activeIngredients: [{ tag: 'naproxen', name: 'Naproxen', amountMg: 500 }],
      },
      NOW
    );
    expect(edited.result.ok).toBe(true);
    state = edited.state;
    // Historical intake snapshot remains untouched
    expect(state.intakes[0].medicationName).toBe('Naproxen 250mg');
    expect(state.intakes[0].strengthLabel).toBe('250mg');

    state = archivePainMedication(state, 'med-naproxen', NOW);
    expect(state.catalog.find((m) => m.id === 'med-naproxen')?.archivedAt).toBeDefined();

    state = restorePainMedication(state, 'med-naproxen', NOW);
    expect(state.catalog.find((m) => m.id === 'med-naproxen')?.archivedAt).toBeUndefined();

    state = deletePainMedication(state, 'med-naproxen');
    expect(state.catalog.some((m) => m.id === 'med-naproxen')).toBe(false);
    expect(state.intakes).toHaveLength(1);
  });

  it('blocks future-date intakes and invalid tablet counts', () => {
    const state = createEmptyMigraineState();
    const future = logMedicationIntake(
      state,
      { medicationId: 'med-paracetamol-500', date: '2026-12-25', time: '10:00' },
      TODAY,
      NOW
    );
    expect(future.result.ok).toBe(false);

    const zeroTablets = logMedicationIntake(
      state,
      { medicationId: 'med-paracetamol-500', date: TODAY, time: '10:00', tabletsTaken: 0 },
      TODAY,
      NOW
    );
    expect(zeroTablets.result.ok).toBe(false);

    const noSumatriptanDose = logMedicationIntake(
      state,
      { medicationId: SEEDED_SUMATRIPTAN_ID, date: TODAY, time: '10:00' },
      TODAY,
      NOW
    );
    expect(noSumatriptanDose.result.ok).toBe(false);
  });

  it('deduplicates mixed medications on the same day and flags >= 10 distinct days in rolling 30d window', () => {
    let state = createEmptyMigraineState();
    // 3 different intakes on the same day -> 1 distinct day
    state = logMedicationIntake(
      state,
      { medicationId: 'med-paracetamol-500', date: '2026-12-10', time: '08:00', tabletsTaken: 2 },
      TODAY,
      NOW,
      'd1-a'
    ).state;
    state = logMedicationIntake(
      state,
      { medicationId: 'med-ibuprofen-200', date: '2026-12-10', time: '12:00', tabletsTaken: 1 },
      TODAY,
      NOW,
      'd1-b'
    ).state;
    state = logMedicationIntake(
      state,
      { medicationId: SEEDED_SUMATRIPTAN_ID, date: '2026-12-10', time: '18:00', doseMg: 50 },
      TODAY,
      NOW,
      'd1-c'
    ).state;

    // Outside rolling 30d window (30 days before 2026-12-24 is 2026-11-24; window starts 2026-11-25)
    state = logMedicationIntake(
      state,
      { medicationId: 'med-paracetamol-500', date: '2026-11-24', time: '09:00' },
      TODAY,
      NOW,
      'too-old'
    ).state;

    expect(evaluatePainMedicationSafety(state.intakes, TODAY).distinctMedicationDays30d).toBe(1);

    // Add 8 more distinct days (total 9)
    const dates = [
      '2026-11-25',
      '2026-11-27',
      '2026-11-29',
      '2026-12-01',
      '2026-12-03',
      '2026-12-05',
      '2026-12-07',
      '2026-12-09',
    ];
    dates.forEach((date, idx) => {
      state = logMedicationIntake(
        state,
        {
          medicationId: idx % 2 === 0 ? 'med-paracetamol-500' : 'med-cocodamol-30-500',
          date,
          time: '10:00',
        },
        TODAY,
        NOW,
        `day-${idx}`
      ).state;
    });

    let summary = evaluatePainMedicationSafety(state.intakes, TODAY);
    expect(summary.distinctMedicationDays30d).toBe(9);
    expect(summary.reboundTenDayFlag).toBe(false);

    // 10th distinct day triggers non-blocking flag
    state = logMedicationIntake(
      state,
      { medicationId: 'med-ibuprofen-200', date: TODAY, time: '11:00' },
      TODAY,
      NOW,
      'day-10'
    ).state;
    summary = evaluatePainMedicationSafety(state.intakes, TODAY);
    expect(summary.distinctMedicationDays30d).toBe(10);
    expect(summary.reboundTenDayFlag).toBe(true);

    // Deleting triggering intake clears flag immediately
    state = deleteMedicationIntake(state, 'day-10');
    summary = evaluatePainMedicationSafety(state.intakes, TODAY);
    expect(summary.distinctMedicationDays30d).toBe(9);
    expect(summary.reboundTenDayFlag).toBe(false);
  });

  it('flags Sumatriptan 2+ consecutive days (case-insensitive) and scopes 7-tablet warning strictly to Sumatriptan', () => {
    let state = createEmptyMigraineState();
    // 12 non-Sumatriptan tablets must NOT count toward Sumatriptan 7-tablet warning
    state = logMedicationIntake(
      state,
      { medicationId: 'med-paracetamol-500', date: '2026-12-15', time: '09:00', tabletsTaken: 12 },
      TODAY,
      NOW,
      'para-12'
    ).state;

    // 6 Sumatriptan tablets across non-consecutive days
    const days = ['2026-12-01', '2026-12-04', '2026-12-08', '2026-12-12', '2026-12-16', TODAY];
    days.forEach((date, idx) => {
      state = logMedicationIntake(
        state,
        { medicationId: SEEDED_SUMATRIPTAN_ID, date, time: '10:00', doseMg: 50, tabletsTaken: 1 },
        TODAY,
        NOW,
        `suma-${idx}`
      ).state;
    });

    let summary = evaluatePainMedicationSafety(state.intakes, TODAY);
    expect(summary.sumatriptanTablets30d).toBe(6);
    expect(summary.sumatriptanSevenTabletWarning).toBe(false);
    expect(summary.sumatriptanConsecutiveFlag).toBe(false);

    // Add 7th Sumatriptan on yesterday with lowercase name -> both warnings trigger
    state = {
      ...state,
      intakes: [
        ...state.intakes,
        {
          id: 'suma-lower',
          medicationId: 'custom-suma',
          medicationName: 'sumatriptan',
          medicationClass: 'triptan',
          strengthLabel: '50mg',
          doseMg: 50,
          tabletsTaken: 1,
          ingredientTags: ['sumatriptan'],
          date: '2026-12-23',
          time: '14:00',
          createdAt: NOW.toISOString(),
          updatedAt: NOW.toISOString(),
        },
      ],
    };

    summary = evaluatePainMedicationSafety(state.intakes, TODAY);
    expect(summary.sumatriptanTablets30d).toBe(7);
    expect(summary.sumatriptanSevenTabletWarning).toBe(true);
    expect(summary.sumatriptanConsecutiveDays).toBe(2);
    expect(summary.sumatriptanConsecutiveFlag).toBe(true);
  });

  it('triggers codeine warning on 3 consecutive days across mixed codeine products and supports snooze/plan note', () => {
    let state = createEmptyMigraineState();
    state = logMedicationIntake(
      state,
      { medicationId: 'med-cocodamol-30-500', date: '2026-12-22', time: '09:00' },
      TODAY,
      NOW,
      'cod-1'
    ).state;
    state = logMedicationIntake(
      state,
      { medicationId: 'med-ibuprofen-codeine-200-12-8', date: '2026-12-23', time: '10:00' },
      TODAY,
      NOW,
      'cod-2'
    ).state;
    state = logMedicationIntake(
      state,
      { medicationId: 'med-cocodamol-30-500', date: TODAY, time: '11:00' },
      TODAY,
      NOW,
      'cod-3'
    ).state;

    let summary = evaluatePainMedicationSafety(state.intakes, TODAY, TODAY, state.codeineAlert);
    expect(summary.codeineConsecutiveDays).toBe(3);
    expect(summary.codeineConsecutiveWarning).toBe(true);
    expect(summary.isCodeineWarningSnoozed).toBe(false);

    const updatedAlert = updateCodeineAlertSettings(state, {
      snoozedUntil: '2026-12-26',
      prescriberPlanNote: 'Reviewed with GP on 24 Dec; tapering.',
    });
    expect(updatedAlert.result.ok).toBe(true);
    state = updatedAlert.state;

    summary = evaluatePainMedicationSafety(state.intakes, TODAY, TODAY, state.codeineAlert);
    expect(summary.codeineConsecutiveWarning).toBe(true);
    expect(summary.isCodeineWarningSnoozed).toBe(true);
    expect(summary.prescriberPlanNote).toBe('Reviewed with GP on 24 Dec; tapering.');

    // Delete 1 day -> warning clears immediately
    state = deleteMedicationIntake(state, 'cod-3');
    summary = evaluatePainMedicationSafety(state.intakes, TODAY, TODAY, state.codeineAlert);
    expect(summary.codeineConsecutiveDays).toBe(2);
    expect(summary.codeineConsecutiveWarning).toBe(false);
  });

  it('detects same-day duplicate active ingredients and clears on deletion', () => {
    let state = createEmptyMigraineState();
    state = logMedicationIntake(
      state,
      { medicationId: 'med-paracetamol-500', date: TODAY, time: '08:00' },
      TODAY,
      NOW,
      'p-1'
    ).state;
    state = logMedicationIntake(
      state,
      { medicationId: 'med-cocodamol-30-500', date: TODAY, time: '12:00' },
      TODAY,
      NOW,
      'c-1'
    ).state;
    state = logMedicationIntake(
      state,
      { medicationId: 'med-ibuprofen-200', date: TODAY, time: '14:00' },
      TODAY,
      NOW,
      'i-1'
    ).state;
    state = logMedicationIntake(
      state,
      { medicationId: 'med-ibuprofen-codeine-200-12-8', date: TODAY, time: '16:00' },
      TODAY,
      NOW,
      'ic-1'
    ).state;

    const overlaps = detectSameDayIngredientOverlaps(state.intakes, TODAY);
    expect(overlaps).toEqual([
      {
        tag: 'codeine',
        medicationNames: ['Co-codamol 30mg/500mg', 'Ibuprofen 200mg & Codeine 12.8mg'],
      },
      {
        tag: 'ibuprofen',
        medicationNames: ['Ibuprofen 200mg', 'Ibuprofen 200mg & Codeine 12.8mg'],
      },
      {
        tag: 'paracetamol',
        medicationNames: ['Co-codamol 30mg/500mg', 'Paracetamol 500mg'],
      },
    ]);

    state = deleteMedicationIntake(state, 'c-1');
    const afterDelete = detectSameDayIngredientOverlaps(state.intakes, TODAY);
    expect(afterDelete.map((o) => o.tag)).toEqual(['ibuprofen']);
  });

  it('highlights Sumatriptan > 200mg in over-limit trend level while tracking all medication days', () => {
    let state = createEmptyMigraineState();
    state = logMedicationIntake(
      state,
      { medicationId: 'med-paracetamol-500', date: '2026-12-22', time: '09:00', tabletsTaken: 2 },
      TODAY,
      NOW
    ).state;
    state = logMedicationIntake(
      state,
      { medicationId: SEEDED_SUMATRIPTAN_ID, date: '2026-12-23', time: '09:00', doseMg: 100 },
      TODAY,
      NOW
    ).state;
    state = logMedicationIntake(
      state,
      {
        medicationId: SEEDED_SUMATRIPTAN_ID,
        date: TODAY,
        time: '09:00',
        doseMg: 100,
        tabletsTaken: 2,
      },
      TODAY,
      NOW
    ).state;
    state = logMedicationIntake(
      state,
      { medicationId: SEEDED_SUMATRIPTAN_ID, date: TODAY, time: '14:00', doseMg: 50 },
      TODAY,
      NOW
    ).state;

    const paraDay = getDailyMedicationSummary(state, '2026-12-22');
    expect(paraDay.level).toBe('normal');
    expect(paraDay.totalTablets).toBe(2);
    expect(describeMedicationDay(paraDay)).toContain('Paracetamol 500mg');

    const okSumaDay = getDailyMedicationSummary(state, '2026-12-23');
    expect(okSumaDay.level).toBe('normal');
    expect(okSumaDay.sumatriptanMg).toBe(100);

    const overDay = getDailyMedicationSummary(state, TODAY);
    expect(overDay.level).toBe('over-limit');
    expect(overDay.sumatriptanMg).toBe(250);
    expect(describeMedicationDay(overDay)).toContain('above 200mg daily max');

    expect(getMedicationTrendDays(state, TODAY)).toHaveLength(30);
  });

  it('migrates legacy v1 Sumatriptan records idempotently without data loss', () => {
    const legacyV1: MigraineStateV1 = {
      version: 1,
      entries: [
        {
          id: 'mig-1',
          date: '2026-12-20',
          status: 'yes',
          painScore: 7,
          startTime: '10:00',
          createdAt: '2026-12-20T10:00:00.000Z',
          updatedAt: '2026-12-20T10:00:00.000Z',
        },
      ],
      medications: [
        {
          id: 'sum-1',
          date: '2026-12-20',
          time: '10:15',
          doseMg: 100,
          createdAt: '2026-12-20T10:15:00.000Z',
          updatedAt: '2026-12-20T10:16:00.000Z',
        },
      ],
    };

    const once = migrateMigraineStateToV2(legacyV1);
    const twice = migrateMigraineStateToV2(once);

    expect(once).toEqual(twice);
    expect(once.version).toBe(2);
    expect(once.catalog).toHaveLength(5);
    expect(once.entries).toEqual(legacyV1.entries);
    expect(once.intakes).toEqual([
      {
        id: 'sum-1',
        medicationId: SEEDED_SUMATRIPTAN_ID,
        medicationName: 'Sumatriptan',
        medicationClass: 'triptan',
        strengthLabel: '100mg',
        doseMg: 100,
        tabletsTaken: 1,
        ingredientTags: ['sumatriptan'],
        date: '2026-12-20',
        time: '10:15',
        createdAt: '2026-12-20T10:15:00.000Z',
        updatedAt: '2026-12-20T10:16:00.000Z',
      },
    ]);
  });

  it('updates existing medication intake cleanly while preserving id and createdAt', () => {
    let state = createEmptyMigraineState();
    const created = logMedicationIntake(
      state,
      { medicationId: SEEDED_SUMATRIPTAN_ID, date: TODAY, time: '09:00', doseMg: 50 },
      TODAY,
      NOW,
      'int-1'
    );
    expect(created.result.ok).toBe(true);
    state = created.state;

    const later = new Date('2026-12-24T13:00:00.000Z');
    const updated = updateMedicationIntake(
      state,
      'int-1',
      { doseMg: 100, tabletsTaken: 2, time: '09:30', note: 'Updated note' },
      later
    );
    expect(updated.result.ok).toBe(true);
    if (!updated.result.ok) return;
    expect(updated.result.value.id).toBe('int-1');
    expect(updated.result.value.doseMg).toBe(100);
    expect(updated.result.value.strengthLabel).toBe('100mg');
    expect(updated.result.value.tabletsTaken).toBe(2);
    expect(updated.result.value.note).toBe('Updated note');
    expect(updated.result.value.createdAt).toBe(NOW.toISOString());
    expect(updated.result.value.updatedAt).toBe(later.toISOString());
  });

  it('rejects invalid catalog mutations, intake logs, and intake updates', () => {
    let state = createEmptyMigraineState();

    // addPainMedication validation errors
    expect(
      addPainMedication(
        state,
        {
          name: '   ',
          medicationClass: 'analgesic',
          strengthLabel: '500mg',
          activeIngredients: [{ name: 'aspirin', tag: 'aspirin', amountMg: 500 }],
        },
        NOW
      ).result.ok
    ).toBe(false);
    expect(
      addPainMedication(
        state,
        {
          name: 'Aspirin',
          medicationClass: 'analgesic',
          strengthLabel: '   ',
          activeIngredients: [{ name: 'aspirin', tag: 'aspirin', amountMg: 500 }],
        },
        NOW
      ).result.ok
    ).toBe(false);
    expect(
      addPainMedication(
        state,
        {
          name: 'Aspirin',
          medicationClass: 'analgesic',
          strengthLabel: '500mg',
          activeIngredients: [],
        },
        NOW
      ).result.ok
    ).toBe(false);

    // updatePainMedication / archive / restore / delete on unknown id
    expect(
      updatePainMedication(
        state,
        'missing-id',
        {
          name: 'Aspirin',
          medicationClass: 'analgesic',
          strengthLabel: '500mg',
          activeIngredients: [{ name: 'aspirin', tag: 'aspirin', amountMg: 500 }],
        },
        NOW
      ).result.ok
    ).toBe(false);
    expect(archivePainMedication(state, 'missing-id', NOW)).toEqual(state);
    expect(restorePainMedication(state, 'missing-id', NOW)).toEqual(state);
    expect(deletePainMedication(state, 'missing-id')).toEqual(state);

    // logMedicationIntake validation errors (unknown med, bad date, future date, bad time, bad tablets, long note)
    expect(
      logMedicationIntake(
        state,
        { medicationId: 'missing-id', date: TODAY, time: '09:00' },
        TODAY,
        NOW
      ).result.ok
    ).toBe(false);
    expect(
      logMedicationIntake(
        state,
        { medicationId: SEEDED_SUMATRIPTAN_ID, date: 'bad-date', time: '09:00' },
        TODAY,
        NOW
      ).result.ok
    ).toBe(false);
    expect(
      logMedicationIntake(
        state,
        { medicationId: SEEDED_SUMATRIPTAN_ID, date: '2026-12-25', time: '09:00' },
        TODAY,
        NOW
      ).result.ok
    ).toBe(false);
    expect(
      logMedicationIntake(
        state,
        { medicationId: SEEDED_SUMATRIPTAN_ID, date: TODAY, time: '99:99' },
        TODAY,
        NOW
      ).result.ok
    ).toBe(false);
    expect(
      logMedicationIntake(
        state,
        { medicationId: SEEDED_SUMATRIPTAN_ID, date: TODAY, time: '09:00', tabletsTaken: 0 },
        TODAY,
        NOW
      ).result.ok
    ).toBe(false);

    // updateMedicationIntake validation errors (missing id, bad tablets, bad time, clearing note & doseMg)
    expect(
      updateMedicationIntake(state, 'missing-intake', { tabletsTaken: 1, time: '09:00' }, NOW)
        .result.ok
    ).toBe(false);
    state = logMedicationIntake(
      state,
      { medicationId: 'med-paracetamol-500', date: TODAY, time: '09:00', note: 'Initial' },
      TODAY,
      NOW,
      'p-upd'
    ).state;
    expect(
      updateMedicationIntake(state, 'p-upd', { tabletsTaken: 0, time: '09:00' }, NOW).result.ok
    ).toBe(false);
    expect(
      updateMedicationIntake(state, 'p-upd', { tabletsTaken: 1, time: 'bad' }, NOW).result.ok
    ).toBe(false);
    const cleared = updateMedicationIntake(
      state,
      'p-upd',
      { tabletsTaken: 2, time: '10:00', doseMg: null, note: '   ' },
      NOW
    );
    expect(cleared.result.ok).toBe(true);
    if (cleared.result.ok) {
      expect(cleared.result.value.note).toBeUndefined();
      expect(cleared.result.value.doseMg).toBeUndefined();
    }

    // describeMedicationDay for empty day and over-limit Sumatriptan day with overlap
    const emptySummary = getDailyMedicationSummary(state, '2026-12-20');
    expect(describeMedicationDay(emptySummary)).toContain('No pain medications logged');

    state = logMedicationIntake(
      state,
      {
        medicationId: SEEDED_SUMATRIPTAN_ID,
        date: TODAY,
        time: '11:00',
        doseMg: 100,
        tabletsTaken: 3,
      },
      TODAY,
      NOW,
      's-over'
    ).state;
    state = logMedicationIntake(
      state,
      { medicationId: 'med-cocodamol-30-500', date: TODAY, time: '12:00' },
      TODAY,
      NOW,
      'c-overlap'
    ).state;
    const overSummary = getDailyMedicationSummary(state, TODAY);
    const desc = describeMedicationDay(overSummary);
    expect(desc).toContain('300mg Sumatriptan');
    expect(desc).toContain('above 200mg daily max');
    expect(desc).toContain('ingredient overlap');
  });
});
