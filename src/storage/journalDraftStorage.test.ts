import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../test/helpers';
import {
  JOURNAL_DRAFT_STORAGE_KEY,
  clearJournalDrafts,
  countJournalDrafts,
  createEmptyJournalDraftState,
  hasAnyJournalDrafts,
  loadJournalDrafts,
  saveJournalDrafts,
} from './journalDraftStorage';
import type { StorageLike } from './preferences';

describe('journalDraftStorage', () => {
  it('returns empty state when no draft key exists (legacy storage)', () => {
    const storage = memoryStorage();
    const loaded = loadJournalDrafts(storage);
    expect(loaded).toEqual(createEmptyJournalDraftState());
    expect(hasAnyJournalDrafts(loaded)).toBe(false);
    expect(countJournalDrafts(loaded)).toBe(0);
  });

  it('saves, sanitizes, and reloads new-entry and edit drafts', () => {
    const storage = memoryStorage();
    const ok = saveJournalDrafts(
      {
        version: 1,
        newEntry: {
          contentHtml:
            '<<x>script>alert(1)</<x>script><p onclick="bad()"><strong>Draft</strong> note</p>',
          templateId: '  ',
          updatedAt: '2026-12-22T17:00:00.000Z',
        },
        edits: {
          j1: {
            contentHtml: '<img src=x onerror="evil()"><p>Edited <em>line</em></p>',
            baseUpdatedAt: '2026-12-22T15:00:00.000Z',
            updatedAt: '2026-12-22T17:05:00.000Z',
          },
        },
      },
      storage
    );
    expect(ok).toBe(true);

    const raw = storage.getItem(JOURNAL_DRAFT_STORAGE_KEY) ?? '';
    expect(raw).not.toContain('<script');
    expect(raw).not.toContain('onerror');
    expect(raw).not.toContain('onclick');

    const loaded = loadJournalDrafts(storage);
    expect(loaded).toEqual({
      version: 1,
      newEntry: {
        contentHtml: '&lt;script&gt;alert(1)script&gt;<p><strong>Draft</strong> note</p>',
        templateId: null,
        updatedAt: '2026-12-22T17:00:00.000Z',
      },
      edits: {
        j1: {
          contentHtml: '<p>Edited <em>line</em></p>',
          baseUpdatedAt: '2026-12-22T15:00:00.000Z',
          updatedAt: '2026-12-22T17:05:00.000Z',
        },
      },
    });
    expect(hasAnyJournalDrafts(loaded)).toBe(true);
    expect(countJournalDrafts(loaded)).toBe(2);
  });

  it('removes the storage key for empty placeholder HTML or cleared drafts', () => {
    const storage = memoryStorage();
    saveJournalDrafts(
      {
        version: 1,
        newEntry: {
          contentHtml: '<p>Keep</p>',
          templateId: null,
          updatedAt: '2026-12-22T17:00:00.000Z',
        },
      },
      storage
    );
    expect(storage.getItem(JOURNAL_DRAFT_STORAGE_KEY)).not.toBeNull();

    saveJournalDrafts(
      {
        version: 1,
        newEntry: {
          contentHtml: '<div><br></div><br>   ',
          templateId: null,
          updatedAt: '2026-12-22T17:01:00.000Z',
        },
      },
      storage
    );
    expect(storage.getItem(JOURNAL_DRAFT_STORAGE_KEY)).toBeNull();

    saveJournalDrafts(
      {
        version: 1,
        newEntry: {
          contentHtml: '<p>Again</p>',
          templateId: null,
          updatedAt: '2026-12-22T17:02:00.000Z',
        },
      },
      storage
    );
    expect(clearJournalDrafts(storage)).toBe(true);
    expect(storage.getItem(JOURNAL_DRAFT_STORAGE_KEY)).toBeNull();
  });

  it('recovers cleanly from malformed, wrong-version, and partial draft payloads', () => {
    const corrupt = memoryStorage({ [JOURNAL_DRAFT_STORAGE_KEY]: '{not json' });
    expect(loadJournalDrafts(corrupt)).toEqual(createEmptyJournalDraftState());

    const wrongVersion = memoryStorage({
      [JOURNAL_DRAFT_STORAGE_KEY]: JSON.stringify({
        version: 2,
        newEntry: {
          contentHtml: '<p>Old</p>',
          templateId: null,
          updatedAt: '2026-12-22T17:00:00.000Z',
        },
      }),
    });
    expect(loadJournalDrafts(wrongVersion)).toEqual(createEmptyJournalDraftState());

    const partial = memoryStorage({
      [JOURNAL_DRAFT_STORAGE_KEY]: JSON.stringify({
        version: 1,
        newEntry: { contentHtml: '<p>No timestamp</p>', templateId: null },
        edits: {
          bad: { contentHtml: '<p>Missing base</p>', updatedAt: '2026-12-22T17:00:00.000Z' },
          '  ': {
            contentHtml: '<p>Blank id</p>',
            baseUpdatedAt: '2026-12-22T15:00:00.000Z',
            updatedAt: '2026-12-22T17:00:00.000Z',
          },
          good: {
            contentHtml: '<p>Valid edit</p>',
            baseUpdatedAt: '2026-12-22T15:00:00.000Z',
            updatedAt: '2026-12-22T17:00:00.000Z',
          },
        },
      }),
    });
    expect(loadJournalDrafts(partial)).toEqual({
      version: 1,
      edits: {
        good: {
          contentHtml: '<p>Valid edit</p>',
          baseUpdatedAt: '2026-12-22T15:00:00.000Z',
          updatedAt: '2026-12-22T17:00:00.000Z',
        },
      },
    });
  });

  it('handles unavailable or quota-throwing storage gracefully', () => {
    expect(loadJournalDrafts(null)).toEqual(createEmptyJournalDraftState());
    expect(
      saveJournalDrafts(
        {
          version: 1,
          newEntry: {
            contentHtml: '<p>Hi</p>',
            templateId: null,
            updatedAt: '2026-12-22T17:00:00.000Z',
          },
        },
        null
      )
    ).toBe(false);

    const quotaStorage: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };
    expect(
      saveJournalDrafts(
        {
          version: 1,
          newEntry: {
            contentHtml: '<p>Hi</p>',
            templateId: null,
            updatedAt: '2026-12-22T17:00:00.000Z',
          },
        },
        quotaStorage
      )
    ).toBe(false);
    expect(clearJournalDrafts(quotaStorage)).toBe(false);
  });
});
