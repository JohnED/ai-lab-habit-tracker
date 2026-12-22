import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JOURNAL_DRAFT_STORAGE_KEY, loadJournalDrafts } from '../storage/journalDraftStorage';
import { memoryStorage } from '../test/helpers';
import { JOURNAL_DRAFT_DEBOUNCE_MS, useJournalDrafts } from './useJournalDrafts';

describe('useJournalDrafts', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounces saves, flushes immediately, and keeps actions referentially stable', () => {
    const storage = memoryStorage();
    const { result, rerender } = renderHook(() => useJournalDrafts(storage));

    const initialSaveNew = result.current.saveNewDraft;
    const initialClearNew = result.current.clearNewDraft;
    const initialSaveEdit = result.current.saveEditDraft;
    const initialFlush = result.current.flushPendingDrafts;

    act(() => {
      result.current.saveNewDraft('<p>Half typed</p>', null);
    });
    expect(storage.getItem(JOURNAL_DRAFT_STORAGE_KEY)).toBeNull();
    expect(result.current.hasUnsavedDrafts).toBe(false);

    act(() => {
      vi.advanceTimersByTime(JOURNAL_DRAFT_DEBOUNCE_MS - 1);
    });
    expect(storage.getItem(JOURNAL_DRAFT_STORAGE_KEY)).toBeNull();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(loadJournalDrafts(storage).newEntry?.contentHtml).toBe('<p>Half typed</p>');
    expect(result.current.hasUnsavedDrafts).toBe(true);
    expect(result.current.unsavedDraftCount).toBe(1);

    // Immediate save skips debounce
    act(() => {
      result.current.saveEditDraft('j1', '<p>Edited</p>', '2026-12-22T10:00:00.000Z', true);
    });
    expect(loadJournalDrafts(storage).edits?.j1.contentHtml).toBe('<p>Edited</p>');
    expect(result.current.unsavedDraftCount).toBe(2);

    rerender();
    expect(result.current.saveNewDraft).toBe(initialSaveNew);
    expect(result.current.clearNewDraft).toBe(initialClearNew);
    expect(result.current.saveEditDraft).toBe(initialSaveEdit);
    expect(result.current.flushPendingDrafts).toBe(initialFlush);
  });

  it('does not create a draft for template-only changes on empty editor and clears empty HTML', () => {
    const storage = memoryStorage();
    const { result } = renderHook(() => useJournalDrafts(storage));

    act(() => {
      result.current.updateNewDraftTemplate('daily-review');
    });
    expect(result.current.hasUnsavedDrafts).toBe(false);
    expect(storage.getItem(JOURNAL_DRAFT_STORAGE_KEY)).toBeNull();

    act(() => {
      result.current.saveNewDraft('<p>Note</p>', null, true);
    });
    act(() => {
      result.current.updateNewDraftTemplate('daily-review');
    });
    expect(loadJournalDrafts(storage).newEntry?.templateId).toBe('daily-review');

    act(() => {
      result.current.saveNewDraft('<div><br></div><br>', 'daily-review');
    });
    expect(result.current.hasUnsavedDrafts).toBe(false);
    expect(storage.getItem(JOURNAL_DRAFT_STORAGE_KEY)).toBeNull();
  });

  it('arms beforeunload while unsaved drafts exist and flushes buffered text on unload/pagehide', () => {
    const storage = memoryStorage();
    const { result } = renderHook(() => useJournalDrafts(storage));

    // Clean state does not block unload
    const cleanEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(cleanEvent);
    expect(cleanEvent.defaultPrevented).toBe(false);

    // Buffered (pre-debounce) text flushes and arms beforeunload
    act(() => {
      result.current.saveNewDraft('<p>Unflushed</p>', null);
    });
    const dirtyEvent = new Event('beforeunload', { cancelable: true });
    act(() => {
      window.dispatchEvent(dirtyEvent);
    });
    expect(dirtyEvent.defaultPrevented).toBe(true);
    expect(loadJournalDrafts(storage).newEntry?.contentHtml).toBe('<p>Unflushed</p>');

    // Clearing removes draft and disarms beforeunload
    act(() => {
      result.current.clearNewDraft();
    });
    const clearedEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(clearedEvent);
    expect(clearedEvent.defaultPrevented).toBe(false);
  });

  it('flushes pending draft on unmount', () => {
    const storage = memoryStorage();
    const { result, unmount } = renderHook(() => useJournalDrafts(storage));

    act(() => {
      result.current.saveNewDraft('<p>Saved on unmount</p>', null);
    });
    unmount();
    expect(loadJournalDrafts(storage).newEntry?.contentHtml).toBe('<p>Saved on unmount</p>');
  });
});
