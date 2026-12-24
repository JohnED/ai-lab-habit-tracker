import { describe, expect, it } from 'vitest';
import {
  SEEDED_SUMATRIPTAN_ID,
  createEmptyMigraineState,
  logMedicationIntake,
  logMigraineEntry,
} from '../domain/habits';
import { memoryStorage } from '../test/helpers';
import {
  MIGRAINE_STORAGE_KEY,
  loadMigraineState,
  parseMigraineState,
  saveMigraineState,
} from './migraineStorage';

const TODAY = '2026-12-11';
const NOW = new Date(2026, 11, 11, 15, 0, 0);

describe('migraineStorage', () => {
  it('saves and loads valid migraine entries (with endNote) and Sumatriptan records on round-trip', () => {
    const storage = memoryStorage();
    let state = createEmptyMigraineState();
    state = logMigraineEntry(
      state,
      {
        date: TODAY,
        status: 'yes',
        painScore: 7,
        startTime: '12:00',
        endDate: TODAY,
        endTime: '14:30',
        note: 'Left temple',
        endNote: 'Cleared after rest',
      },
      TODAY,
      NOW,
      'm-1'
    ).state;
    state = logMedicationIntake(
      state,
      {
        medicationId: SEEDED_SUMATRIPTAN_ID,
        date: '2026-12-10',
        time: '22:15',
        doseMg: 50,
      },
      TODAY,
      NOW,
      's-1'
    ).state;

    expect(saveMigraineState(state, storage)).toBe(true);
    const loaded = loadMigraineState(storage);
    expect(loaded).toEqual(state);
  });

  it('recovers cleanly from missing, malformed, legacy, or partially invalid payloads', () => {
    expect(loadMigraineState(memoryStorage())).toEqual(createEmptyMigraineState());
    expect(loadMigraineState(memoryStorage({ [MIGRAINE_STORAGE_KEY]: '{not-json' }))).toEqual(
      createEmptyMigraineState()
    );
    expect(parseMigraineState({ version: 3, entries: [] })).toBeNull();

    // Legacy v1 payload missing `medications` array migrates to v2 with seeded defaults and [] intakes
    const legacy = parseMigraineState({
      version: 1,
      entries: [
        {
          id: 'legacy-no',
          date: TODAY,
          createdAt: NOW.toISOString(),
          updatedAt: NOW.toISOString(),
          status: 'no',
          sumatriptanMg: 100,
          note: '  Clear day  ',
        },
      ],
    });
    expect(legacy?.version).toBe(2);
    expect(legacy?.entries).toHaveLength(1);
    expect(legacy?.catalog).toHaveLength(5);
    expect(legacy?.intakes).toEqual([]);

    const parsed = parseMigraineState({
      version: 1,
      entries: [
        {
          id: 'valid-ended',
          date: TODAY,
          createdAt: NOW.toISOString(),
          status: 'cusp',
          startTime: '09:00',
          endDate: TODAY,
          endTime: '11:00',
          note: '  Screen glare  ',
          endNote: '  Settled  ',
        },
        {
          id: 'invalid-cusp-no-note',
          date: TODAY,
          createdAt: NOW.toISOString(),
          status: 'cusp',
          startTime: '09:00',
          note: '   ',
        },
        {
          id: 'invalid-yes-no-pain',
          date: TODAY,
          createdAt: NOW.toISOString(),
          status: 'yes',
          startTime: '09:00',
        },
        {
          id: 'invalid-end-before-start',
          date: TODAY,
          createdAt: NOW.toISOString(),
          status: 'yes',
          painScore: 5,
          startTime: '12:00',
          endDate: TODAY,
          endTime: '11:00',
        },
        {
          id: 'valid-ongoing-cusp',
          date: '2026-12-10',
          createdAt: NOW.toISOString(),
          status: 'cusp',
          startTime: '19:00',
          note: 'Eyestrain',
          endNote: 'Stripped because ongoing',
        },
      ],
      medications: [
        {
          id: 'valid-med',
          date: '2026-12-10',
          time: '21:30',
          doseMg: 100,
          createdAt: NOW.toISOString(),
        },
        {
          id: 'invalid-dose',
          date: '2026-12-10',
          time: '21:30',
          doseMg: 0,
          createdAt: NOW.toISOString(),
        },
        {
          id: 'invalid-time',
          date: '2026-12-10',
          time: '25:99',
          doseMg: 50,
          createdAt: NOW.toISOString(),
        },
      ],
    });

    expect(parsed?.entries).toHaveLength(2);
    expect(parsed?.entries[0]).toMatchObject({
      id: 'valid-ended',
      status: 'cusp',
      note: 'Screen glare',
      endNote: 'Settled',
    });
    expect(parsed?.entries[1]).toMatchObject({
      id: 'valid-ongoing-cusp',
      status: 'cusp',
      note: 'Eyestrain',
    });
    expect(parsed?.entries[1].endNote).toBeUndefined();
    expect(parsed?.version).toBe(2);
    expect(parsed?.intakes).toHaveLength(1);
    expect(parsed?.intakes[0]).toMatchObject({
      id: 'valid-med',
      medicationId: SEEDED_SUMATRIPTAN_ID,
      medicationName: 'Sumatriptan',
      strengthLabel: '100mg',
      tabletsTaken: 1,
      ingredientTags: ['sumatriptan'],
      date: '2026-12-10',
      time: '21:30',
      doseMg: 100,
    });
  });
});
