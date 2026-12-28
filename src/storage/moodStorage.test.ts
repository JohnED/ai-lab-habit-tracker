import { createEmptyMoodState, logMoodEntry } from '../domain/habits';
import { memoryStorage } from '../test/helpers';
import { MOOD_STORAGE_KEY, loadMoodState, parseMoodState, saveMoodState } from './moodStorage';

describe('moodStorage', () => {
  it('round-trips mood entries, notes, and heatmap metadata through storage', () => {
    const storage = memoryStorage();
    const when = new Date(2026, 11, 9, 14, 25, 0);
    const { state } = logMoodEntry(
      createEmptyMoodState(),
      8,
      'Clear afternoon focus',
      when,
      'entry-1'
    );

    expect(saveMoodState(state, storage)).toBe(true);
    const loaded = loadMoodState(storage);
    expect(loaded).toEqual(state);
  });

  it('recovers cleanly from missing, malformed JSON, or invalid version payloads', () => {
    expect(loadMoodState(memoryStorage())).toEqual(createEmptyMoodState());
    expect(loadMoodState(memoryStorage({ [MOOD_STORAGE_KEY]: '{not-json' }))).toEqual(
      createEmptyMoodState()
    );
    expect(
      loadMoodState(
        memoryStorage({ [MOOD_STORAGE_KEY]: JSON.stringify({ version: 2, entries: [] }) })
      )
    ).toEqual(createEmptyMoodState());
    expect(parseMoodState({ version: 1, entries: 'bad' })).toBeNull();
  });

  it('drops invalid entries and malformed notes while keeping valid entries intact', () => {
    const payload = {
      version: 1,
      entries: [
        {
          id: 'valid-1',
          score: 7,
          createdAt: '2026-12-09T10:00:00.000Z',
          date: '2026-12-09',
          dayOfWeek: 3,
          hourOfDay: 10,
          note: {
            text: 'Steady morning',
            createdAt: '2026-12-09T10:00:00.000Z',
            updatedAt: '2026-12-09T10:05:00.000Z',
          },
        },
        {
          id: 'valid-2-bad-note',
          score: 5,
          createdAt: '2026-12-09T11:00:00.000Z',
          date: '2026-12-09',
          dayOfWeek: 3,
          hourOfDay: 11,
          note: { text: '   ' },
        },
        {
          id: 'bad-score',
          score: 11,
          createdAt: '2026-12-09T12:00:00.000Z',
          date: '2026-12-09',
          dayOfWeek: 3,
          hourOfDay: 12,
        },
        {
          id: 'bad-hour',
          score: 6,
          createdAt: '2026-12-09T12:00:00.000Z',
          date: '2026-12-09',
          dayOfWeek: 3,
          hourOfDay: 25,
        },
        {
          id: 'bad-date',
          score: 6,
          createdAt: '2026-12-09T12:00:00.000Z',
          date: 'not-a-date',
          dayOfWeek: 3,
          hourOfDay: 12,
        },
      ],
    };

    const parsed = loadMoodState(memoryStorage({ [MOOD_STORAGE_KEY]: JSON.stringify(payload) }));
    expect(parsed.entries).toHaveLength(2);
    expect(parsed.entries[0].id).toBe('valid-1');
    expect(parsed.entries[0].note?.text).toBe('Steady morning');
    expect(parsed.entries[1].id).toBe('valid-2-bad-note');
    expect(parsed.entries[1].note).toBeUndefined();
  });

  it('deduplicates entry IDs and truncates over-limit notes on cache read', () => {
    const payload = {
      version: 1,
      entries: [
        {
          id: 'dup-1',
          score: 7,
          createdAt: '2026-12-09T10:00:00.000Z',
          date: '2026-12-09',
          dayOfWeek: 3,
          hourOfDay: 10,
          note: { text: 'a'.repeat(5000) },
        },
        {
          id: 'dup-1',
          score: 3,
          createdAt: '2026-12-09T11:00:00.000Z',
          date: '2026-12-09',
          dayOfWeek: 3,
          hourOfDay: 11,
        },
      ],
    };

    const parsed = parseMoodState(payload);
    expect(parsed?.entries).toHaveLength(1);
    expect(parsed?.entries[0].score).toBe(7);
    expect(parsed?.entries[0].note?.text.length).toBe(4000);
  });
});
