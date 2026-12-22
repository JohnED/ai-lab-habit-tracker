import { describe, expect, it } from 'vitest';
import { addJournalEntry, createEmptyJournalState } from '../domain/habits';
import { memoryStorage } from '../test/helpers';
import { JOURNAL_STORAGE_KEY, loadJournalState, saveJournalState } from './journalStorage';
import { MOOD_STORAGE_KEY, STORAGE_KEY } from './preferences';

describe('journalStorage', () => {
  it('hydrates cleanly to empty journal state for legacy localStorage without journal key', () => {
    const storage = memoryStorage({
      [STORAGE_KEY]: JSON.stringify({ version: 1, habits: [], completions: {}, overrides: {} }),
      [MOOD_STORAGE_KEY]: JSON.stringify({ version: 1, entries: [] }),
    });

    const loaded = loadJournalState(storage);
    expect(loaded).toEqual({ version: 1, entries: [] });
    // Legacy keys untouched
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull();
    expect(storage.getItem(MOOD_STORAGE_KEY)).not.toBeNull();
  });

  it('persists and reloads sanitized journal entries with templateId', () => {
    const storage = memoryStorage();
    const now = new Date(2026, 11, 16, 10, 15, 0);
    const { state } = addJournalEntry(
      createEmptyJournalState(),
      { id: 'j-1', contentHtml: '<p><strong>Hello</strong> world</p>' },
      now
    );

    expect(saveJournalState(state, storage)).toBe(true);
    const loaded = loadJournalState(storage);
    expect(loaded.version).toBe(1);
    expect(loaded.entries).toHaveLength(1);
    expect(loaded.entries[0]).toMatchObject({
      id: 'j-1',
      contentHtml: '<p><strong>Hello</strong> world</p>',
      plainText: 'Hello world',
      templateId: null,
      date: '2026-12-16',
    });
  });

  it('recovers gracefully from malformed JSON and partial/invalid entries', () => {
    const broken = memoryStorage({ [JOURNAL_STORAGE_KEY]: '{not-valid-json' });
    expect(loadJournalState(broken)).toEqual({ version: 1, entries: [] });

    const partial = memoryStorage({
      [JOURNAL_STORAGE_KEY]: JSON.stringify({
        version: 1,
        entries: [
          {
            id: 'valid-1',
            contentHtml: '<p>Keep me</p><script>alert(1)</script>',
            createdAt: '2026-12-16T10:00:00.000Z',
          },
          { id: '', contentHtml: '<p>Missing id</p>', createdAt: '2026-12-16T10:00:00.000Z' },
          { id: 'bad-ts', contentHtml: '<p>Bad ts</p>', createdAt: 'not-a-date' },
          { id: 'empty', contentHtml: '   ', createdAt: '2026-12-16T10:00:00.000Z' },
        ],
      }),
    });

    const loaded = loadJournalState(partial);
    expect(loaded.entries).toHaveLength(1);
    expect(loaded.entries[0].id).toBe('valid-1');
    expect(loaded.entries[0].contentHtml).toBe('<p>Keep me</p>');
    expect(loaded.entries[0].updatedAt).toBe('2026-12-16T10:00:00.000Z');
    expect(loaded.entries[0].templateId).toBeNull();
  });
});
