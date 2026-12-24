import { describe, expect, it } from 'vitest';
import {
  PAIN_SCALE,
  SEEDED_SUMATRIPTAN_ID,
  SUMATRIPTAN_DAILY_MAX_MG,
  createEmptyMigraineState,
  deleteMedicationIntake,
  deleteMigraineEntry,
  describeMedicationDay,
  describeMigraineDay,
  formatEpisodeDuration,
  formatLocalTime,
  getDailyMedicationSummary,
  getDailyMigraineSummary,
  getIntakesForDate,
  getMedicationTrendDays,
  getMigraineEntriesForDate,
  getMigraineTrendDays,
  getOpenOngoingMigrainesBeforeDate,
  isMigraineEntryOngoing,
  logMedicationIntake,
  logMigraineEntry,
  resolveOngoingMigraine,
  resolveSumatriptanDate,
  updateMedicationIntake,
  updateMigraineEntry,
} from './habits';

const TODAY = '2026-12-11';
const NOW = new Date(2026, 11, 11, 14, 30, 0);

describe('migraine domain', () => {
  it('exposes an ordered 1 to 10 pain scale', () => {
    expect(PAIN_SCALE).toHaveLength(10);
    expect(PAIN_SCALE.map((p) => p.score)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('formats local wall-clock time as HH:MM', () => {
    expect(formatLocalTime(new Date(2026, 11, 11, 7, 5, 0))).toBe('07:05');
    expect(formatLocalTime(new Date(2026, 11, 11, 19, 45, 0))).toBe('19:45');
  });

  it('logs No check-ins with optional note and omits pain, timeframe, and endNote', () => {
    let state = createEmptyMigraineState();
    const res1 = logMigraineEntry(
      state,
      {
        date: TODAY,
        status: 'no',
        painScore: 5,
        startTime: '10:00',
        note: '  Bright screens felt fine  ',
        endNote: 'Ignored on No',
      },
      TODAY,
      NOW,
      'm-1'
    );
    expect(res1.result.ok).toBe(true);
    if (res1.result.ok) {
      expect(res1.result.value).toMatchObject({
        id: 'm-1',
        date: TODAY,
        status: 'no',
        note: 'Bright screens felt fine',
      });
      expect(res1.result.value.painScore).toBeUndefined();
      expect(res1.result.value.startTime).toBeUndefined();
      expect(res1.result.value.endNote).toBeUndefined();
      expect(isMigraineEntryOngoing(res1.result.value)).toBe(false);
    }

    state = res1.state;
    const res2 = logMigraineEntry(state, { date: TODAY, status: 'no' }, TODAY, NOW, 'm-2');
    expect(res2.result.ok).toBe(true);
    if (res2.result.ok) {
      expect(res2.result.value.note).toBeUndefined();
    }
  });

  it('requires a non-empty onset note on Cusp and stores optional endNote only when ended', () => {
    const empty = createEmptyMigraineState();
    const rejected = logMigraineEntry(
      empty,
      { date: TODAY, status: 'cusp', startTime: '09:00', note: '   ' },
      TODAY,
      NOW
    );
    expect(rejected.result.ok).toBe(false);

    const ongoing = logMigraineEntry(
      empty,
      {
        date: TODAY,
        status: 'cusp',
        startTime: '09:00',
        note: 'Mild eyestrain',
        endNote: 'Should not attach while ongoing',
      },
      TODAY,
      NOW,
      'c-1'
    );
    expect(ongoing.result.ok).toBe(true);
    if (ongoing.result.ok) {
      expect(ongoing.result.value.painScore).toBeUndefined();
      expect(ongoing.result.value.endNote).toBeUndefined();
      expect(isMigraineEntryOngoing(ongoing.result.value)).toBe(true);
    }

    const ended = logMigraineEntry(
      empty,
      {
        date: TODAY,
        status: 'cusp',
        startTime: '09:00',
        endTime: '11:30',
        note: 'Mild eyestrain',
        endNote: '  Cleared after break  ',
      },
      TODAY,
      NOW,
      'c-2'
    );
    expect(ended.result.ok).toBe(true);
    if (ended.result.ok) {
      expect(ended.result.value.note).toBe('Mild eyestrain');
      expect(ended.result.value.endNote).toBe('Cleared after break');
      expect(formatEpisodeDuration(ended.result.value)).toBe('2h 30m');
    }
  });

  it('requires a 1-10 pain score on Yes and preserves both onset note and optional endNote', () => {
    const empty = createEmptyMigraineState();
    const missingPain = logMigraineEntry(
      empty,
      { date: TODAY, status: 'yes', startTime: '13:30' },
      TODAY,
      NOW
    );
    expect(missingPain.result.ok).toBe(false);

    const valid = logMigraineEntry(
      empty,
      {
        date: TODAY,
        status: 'yes',
        painScore: 7,
        startTime: '13:30',
        endTime: '17:45',
        note: 'Left temple throb',
        endNote: 'Lifted after dark room rest',
      },
      TODAY,
      NOW,
      'y-1'
    );
    expect(valid.result.ok).toBe(true);
    if (valid.result.ok) {
      expect(valid.result.value.painScore).toBe(7);
      expect(valid.result.value.endDate).toBe(TODAY);
      expect(valid.result.value.endTime).toBe('17:45');
      expect(valid.result.value.note).toBe('Left temple throb');
      expect(valid.result.value.endNote).toBe('Lifted after dark room rest');
      expect(formatEpisodeDuration(valid.result.value)).toBe('4h 15m');
      expect(isMigraineEntryOngoing(valid.result.value)).toBe(false);
    }
  });

  it('rejects future dates and end timestamps earlier than start timestamps', () => {
    const empty = createEmptyMigraineState();
    expect(
      logMigraineEntry(empty, { date: '2026-12-12', status: 'no' }, TODAY, NOW).result.ok
    ).toBe(false);

    expect(
      logMigraineEntry(
        empty,
        {
          date: TODAY,
          status: 'yes',
          painScore: 6,
          startTime: '15:00',
          endDate: TODAY,
          endTime: '14:30',
        },
        TODAY,
        NOW
      ).result.ok
    ).toBe(false);

    expect(
      logMigraineEntry(
        empty,
        {
          date: '2026-12-10',
          status: 'yes',
          painScore: 6,
          startTime: '19:00',
          endDate: '2026-12-12',
          endTime: '08:00',
        },
        TODAY,
        NOW
      ).result.ok
    ).toBe(false);
  });

  it('supports past-day logging, ongoing resolution with optional endNote preserving onset note, unrestricted edits, and deletion', () => {
    let state = createEmptyMigraineState();
    state = logMigraineEntry(
      state,
      {
        date: '2026-12-10',
        status: 'yes',
        painScore: 8,
        startTime: '19:00',
        note: 'Triggered by glare',
      },
      TODAY,
      new Date(2026, 11, 10, 19, 5, 0),
      'overnight'
    ).state;

    expect(getOpenOngoingMigrainesBeforeDate(state, TODAY).map((e) => e.id)).toEqual(['overnight']);

    const resolved = resolveOngoingMigraine(
      state,
      'overnight',
      TODAY,
      '10:30',
      TODAY,
      'Cleared after sleep',
      NOW
    );
    expect(resolved.result.ok).toBe(true);
    state = resolved.state;
    expect(getOpenOngoingMigrainesBeforeDate(state, TODAY)).toEqual([]);
    if (resolved.result.ok) {
      expect(formatEpisodeDuration(resolved.result.value)).toBe('15h 30m');
      expect(resolved.result.value.note).toBe('Triggered by glare');
      expect(resolved.result.value.endNote).toBe('Cleared after sleep');
    }

    const edited = updateMigraineEntry(
      state,
      'overnight',
      {
        date: '2026-12-10',
        status: 'cusp',
        startTime: '19:00',
        endDate: '2026-12-10',
        endTime: '22:00',
        note: 'Caught early',
        endNote: 'Resolved same night',
      },
      TODAY,
      NOW
    );
    expect(edited.result.ok).toBe(true);
    state = edited.state;
    expect(getMigraineEntriesForDate(state, '2026-12-10')[0]).toMatchObject({
      status: 'cusp',
      note: 'Caught early',
      endNote: 'Resolved same night',
    });

    state = deleteMigraineEntry(state, 'overnight');
    expect(state.entries).toHaveLength(0);
  });

  it('logs, updates, and deletes standalone Sumatriptan doses for Today and Yesterday with resolved local dates', () => {
    expect(resolveSumatriptanDate('today', TODAY)).toBe('2026-12-11');
    expect(resolveSumatriptanDate('yesterday', TODAY)).toBe('2026-12-10');

    let state = createEmptyMigraineState();
    // Reject missing dose or invalid time
    expect(
      logMedicationIntake(
        state,
        {
          medicationId: SEEDED_SUMATRIPTAN_ID,
          date: resolveSumatriptanDate('today', TODAY),
          time: '14:30',
          doseMg: null,
        },
        TODAY,
        NOW
      ).result.ok
    ).toBe(false);
    expect(
      logMedicationIntake(
        state,
        {
          medicationId: SEEDED_SUMATRIPTAN_ID,
          date: resolveSumatriptanDate('today', TODAY),
          time: '99:99',
          doseMg: 50,
        },
        TODAY,
        NOW
      ).result.ok
    ).toBe(false);

    // Log Yesterday 50mg at 22:15 and Today 100mg at 08:30
    const yRes = logMedicationIntake(
      state,
      {
        medicationId: SEEDED_SUMATRIPTAN_ID,
        date: resolveSumatriptanDate('yesterday', TODAY),
        time: '22:15',
        doseMg: 50,
      },
      TODAY,
      NOW,
      'dose-y'
    );
    expect(yRes.result.ok).toBe(true);
    state = yRes.state;
    expect(getIntakesForDate(state, '2026-12-10')[0]).toMatchObject({
      id: 'dose-y',
      date: '2026-12-10',
      time: '22:15',
      doseMg: 50,
    });
    expect(state.entries).toHaveLength(0);

    const tRes = logMedicationIntake(
      state,
      {
        medicationId: SEEDED_SUMATRIPTAN_ID,
        date: resolveSumatriptanDate('today', TODAY),
        time: '08:30',
        doseMg: 100,
      },
      TODAY,
      NOW,
      'dose-t'
    );
    expect(tRes.result.ok).toBe(true);
    state = tRes.state;

    // Edit dose and time
    const edited = updateMedicationIntake(
      state,
      'dose-y',
      { time: '22:45', doseMg: 100, tabletsTaken: 1 },
      NOW
    );
    expect(edited.result.ok).toBe(true);
    state = edited.state;
    expect(getIntakesForDate(state, '2026-12-10')[0]).toMatchObject({
      time: '22:45',
      doseMg: 100,
    });

    // Delete dose
    state = deleteMedicationIntake(state, 'dose-y');
    expect(getIntakesForDate(state, '2026-12-10')).toHaveLength(0);
    expect(getIntakesForDate(state, TODAY)).toHaveLength(1);
  });

  it('rolls up 30-day Migraine & Intensity peak severity, clear No days, and overnight overlaps', () => {
    let state = createEmptyMigraineState();
    state = logMigraineEntry(state, { date: '2026-12-08', status: 'no' }, TODAY, NOW, 'd8').state;
    state = logMigraineEntry(
      state,
      { date: '2026-12-09', status: 'no' },
      TODAY,
      NOW,
      'd9-no'
    ).state;
    state = logMigraineEntry(
      state,
      {
        date: '2026-12-09',
        status: 'yes',
        painScore: 8,
        startTime: '15:00',
        endDate: '2026-12-09',
        endTime: '19:00',
      },
      TODAY,
      NOW,
      'd9-yes'
    ).state;
    state = logMigraineEntry(
      state,
      {
        date: '2026-12-10',
        status: 'yes',
        painScore: 7,
        startTime: '19:00',
        endDate: '2026-12-11',
        endTime: '10:30',
      },
      TODAY,
      NOW,
      'd10-ov'
    ).state;

    expect(getDailyMigraineSummary(state, '2026-12-07', TODAY).level).toBe('empty');
    expect(getDailyMigraineSummary(state, '2026-12-08', TODAY).level).toBe('clear');
    expect(getDailyMigraineSummary(state, '2026-12-09', TODAY)).toMatchObject({
      peakStatus: 'yes',
      peakPain: 8,
      level: 'severe',
    });
    expect(getDailyMigraineSummary(state, '2026-12-10', TODAY)).toMatchObject({
      peakStatus: 'yes',
      peakPain: 7,
      level: 'moderate',
    });
    expect(getDailyMigraineSummary(state, '2026-12-11', TODAY)).toMatchObject({
      peakStatus: 'yes',
      peakPain: 7,
      level: 'moderate',
    });

    const trend = getMigraineTrendDays(state, TODAY, 30);
    expect(trend).toHaveLength(30);
    expect(describeMigraineDay(getDailyMigraineSummary(state, '2026-12-08', TODAY))).toContain(
      'Clear'
    );
    expect(describeMigraineDay(getDailyMigraineSummary(state, '2026-12-09', TODAY))).toContain(
      'peak pain 8 / 10'
    );
  });

  it('rolls up 30-day Sumatriptan intake from standalone doses and flags days exceeding 200mg as over-limit', () => {
    let state = createEmptyMigraineState();
    // Dec 9 (yesterday relative to Dec 10): 200mg (100 + 100) -> normal
    state = logMedicationIntake(
      state,
      {
        medicationId: SEEDED_SUMATRIPTAN_ID,
        date: resolveSumatriptanDate('yesterday', '2026-12-10'),
        time: '09:00',
        doseMg: 100,
      },
      '2026-12-10',
      NOW,
      's1'
    ).state;
    state = logMedicationIntake(
      state,
      {
        medicationId: SEEDED_SUMATRIPTAN_ID,
        date: resolveSumatriptanDate('yesterday', '2026-12-10'),
        time: '15:00',
        doseMg: 100,
      },
      '2026-12-10',
      NOW,
      's2'
    ).state;

    // Dec 10 (yesterday relative to Dec 11): 250mg (100 + 100 + 50) -> over-limit (> 200mg)
    state = logMedicationIntake(
      state,
      {
        medicationId: SEEDED_SUMATRIPTAN_ID,
        date: resolveSumatriptanDate('yesterday', TODAY),
        time: '08:00',
        doseMg: 100,
      },
      TODAY,
      NOW,
      's3'
    ).state;
    state = logMedicationIntake(
      state,
      {
        medicationId: SEEDED_SUMATRIPTAN_ID,
        date: resolveSumatriptanDate('yesterday', TODAY),
        time: '13:00',
        doseMg: 100,
      },
      TODAY,
      NOW,
      's4'
    ).state;
    state = logMedicationIntake(
      state,
      {
        medicationId: SEEDED_SUMATRIPTAN_ID,
        date: resolveSumatriptanDate('yesterday', TODAY),
        time: '20:00',
        doseMg: 50,
      },
      TODAY,
      NOW,
      's5'
    ).state;

    expect(SUMATRIPTAN_DAILY_MAX_MG).toBe(200);
    expect(getDailyMedicationSummary(state, '2026-12-08')).toMatchObject({
      totalMg: 0,
      doseCount: 0,
      level: 'none',
    });
    expect(getDailyMedicationSummary(state, '2026-12-09')).toMatchObject({
      totalMg: 200,
      doseCount: 2,
      level: 'normal',
    });
    const overDay = getDailyMedicationSummary(state, '2026-12-10');
    expect(overDay).toMatchObject({
      totalMg: 250,
      doseCount: 3,
      level: 'over-limit',
    });
    expect(describeMedicationDay(overDay)).toContain('above 200mg daily max');
    expect(getMedicationTrendDays(state, TODAY, 30)).toHaveLength(30);
    expect(getDailyMedicationSummary(state, '2026-12-11').totalMg).toBe(0);
  });
});
