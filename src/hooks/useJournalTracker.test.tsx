import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { loadJournalState } from '../storage/journalStorage';
import { memoryStorage } from '../test/helpers';
import { useJournalTracker } from './useJournalTracker';

describe('useJournalTracker', () => {
  it('creates, updates, deletes, and persists standalone journal entries with stable actions', () => {
    const storage = memoryStorage();
    const { result, rerender } = renderHook(() => useJournalTracker(storage));

    const initialAdd = result.current.addJournalEntry;
    let entryId = '';

    act(() => {
      const res = result.current.addJournalEntry({
        contentHtml: '<p><strong>First</strong> entry</p>',
      });
      expect(res.ok).toBe(true);
      if (res.ok) entryId = res.value.id;
    });

    expect(result.current.state.entries).toHaveLength(1);
    expect(loadJournalState(storage).entries).toHaveLength(1);

    rerender();
    expect(result.current.addJournalEntry).toBe(initialAdd);

    act(() => {
      const res = result.current.updateJournalEntry(entryId, {
        contentHtml: '<p><em>Edited</em> entry</p>',
      });
      expect(res.ok).toBe(true);
    });

    expect(result.current.state.entries[0].contentHtml).toBe('<p><em>Edited</em> entry</p>');
    expect(loadJournalState(storage).entries[0].plainText).toBe('Edited entry');

    act(() => {
      const res = result.current.deleteJournalEntry(entryId);
      expect(res.ok).toBe(true);
    });

    expect(result.current.state.entries).toHaveLength(0);
    expect(loadJournalState(storage).entries).toHaveLength(0);
  });
});
