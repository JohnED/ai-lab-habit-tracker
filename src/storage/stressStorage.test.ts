import { createEmptyStressState, logStressEntry } from '../domain/habits';
import { memoryStorage } from '../test/helpers';
import type { StorageLike } from './preferences';
import {
  STRESS_STORAGE_KEY,
  loadStressState,
  parseStressState,
  saveStressState,
} from './stressStorage';

describe('stressStorage', () => {
  it('round-trips Work and Home stress entries, notes, and heatmap metadata through storage', () => {
    const storage = memoryStorage();
    const morning = new Date(2026, 11, 9, 9, 15, 0);
    const evening = new Date(2026, 11, 9, 19, 40, 0);

    let state = logStressEntry(
      createEmptyStressState(),
      'work',
      7,
      'Tight release deadline',
      morning,
      'work-1'
    ).state;
    state = logStressEntry(state, 'home', 3, 'Quiet dinner prep', evening, 'home-1').state;

    expect(saveStressState(state, storage)).toBe(true);
    expect(storage.getItem(STRESS_STORAGE_KEY)).not.toBeNull();
    expect(loadStressState(storage)).toEqual(state);
  });

  it('recovers cleanly from missing, malformed JSON, invalid version, or throwing storage', () => {
    expect(loadStressState(memoryStorage())).toEqual(createEmptyStressState());
    expect(loadStressState(memoryStorage({ [STRESS_STORAGE_KEY]: '{not-json' }))).toEqual(
      createEmptyStressState()
    );
    expect(
      loadStressState(
        memoryStorage({ [STRESS_STORAGE_KEY]: JSON.stringify({ version: 2, entries: [] }) })
      )
    ).toEqual(createEmptyStressState());
    expect(parseStressState({ version: 1, entries: 'bad' })).toBeNull();

    const throwingStorage: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };
    expect(loadStressState(throwingStorage)).toEqual(createEmptyStressState());
    expect(saveStressState(createEmptyStressState(), throwingStorage)).toBe(false);
  });

  it('drops corrupted entries and blank notes while keeping valid Work and Home entries intact', () => {
    const payload = {
      version: 1,
      entries: [
        {
          id: 'valid-work',
          domain: 'work',
          score: 8,
          createdAt: '2026-12-09T10:00:00.000Z',
          date: '2026-12-09',
          dayOfWeek: 3,
          hourOfDay: 10,
          note: {
            text: 'Back-to-back incident calls',
            createdAt: '2026-12-09T10:00:00.000Z',
            updatedAt: '2026-12-09T10:05:00.000Z',
          },
        },
        {
          id: 'valid-home-blank-note',
          domain: 'home',
          score: 4,
          createdAt: '2026-12-09T18:00:00.000Z',
          date: '2026-12-09',
          dayOfWeek: 3,
          hourOfDay: 18,
          note: { text: '   ' },
        },
        {
          id: 'bad-domain',
          domain: 'commute',
          score: 5,
          createdAt: '2026-12-09T12:00:00.000Z',
          date: '2026-12-09',
          dayOfWeek: 3,
          hourOfDay: 12,
        },
        {
          id: 'bad-score',
          domain: 'work',
          score: 11,
          createdAt: '2026-12-09T12:00:00.000Z',
          date: '2026-12-09',
          dayOfWeek: 3,
          hourOfDay: 12,
        },
        {
          id: 'bad-hour',
          domain: 'home',
          score: 6,
          createdAt: '2026-12-09T12:00:00.000Z',
          date: '2026-12-09',
          dayOfWeek: 3,
          hourOfDay: 24,
        },
        {
          id: 'bad-weekday',
          domain: 'work',
          score: 6,
          createdAt: '2026-12-09T12:00:00.000Z',
          date: '2026-12-09',
          dayOfWeek: 7,
          hourOfDay: 12,
        },
        {
          id: 'bad-date',
          domain: 'work',
          score: 6,
          createdAt: '2026-12-09T12:00:00.000Z',
          date: 'not-a-date',
          dayOfWeek: 3,
          hourOfDay: 12,
        },
      ],
    };

    const parsed = loadStressState(
      memoryStorage({ [STRESS_STORAGE_KEY]: JSON.stringify(payload) })
    );
    expect(parsed.entries).toHaveLength(2);
    expect(parsed.entries[0]).toMatchObject({
      id: 'valid-work',
      domain: 'work',
      score: 8,
      note: { text: 'Back-to-back incident calls' },
    });
    expect(parsed.entries[1]).toMatchObject({
      id: 'valid-home-blank-note',
      domain: 'home',
      score: 4,
    });
    expect(parsed.entries[1].note).toBeUndefined();
  });

  it('deduplicates entry IDs and truncates over-limit notes on cache read', () => {
    const payload = {
      version: 1,
      entries: [
        {
          id: 'dup-stress',
          domain: 'work',
          score: 8,
          createdAt: '2026-12-09T10:00:00.000Z',
          date: '2026-12-09',
          dayOfWeek: 3,
          hourOfDay: 10,
          note: { text: 'b'.repeat(5000) },
        },
        {
          id: 'dup-stress',
          domain: 'home',
          score: 2,
          createdAt: '2026-12-09T11:00:00.000Z',
          date: '2026-12-09',
          dayOfWeek: 3,
          hourOfDay: 11,
        },
      ],
    };

    const parsed = parseStressState(payload);
    expect(parsed?.entries).toHaveLength(1);
    expect(parsed?.entries[0].score).toBe(8);
    expect(parsed?.entries[0].note?.text.length).toBe(4000);
  });
});
