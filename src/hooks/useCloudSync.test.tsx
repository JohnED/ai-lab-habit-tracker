import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { err, ok } from '../domain/habits';
import {
  createEmptyCloudDataset,
  createMockCloudRepository,
  memoryStorage,
  seedWaterAndRun,
} from '../test/helpers';
import { STORAGE_KEY } from '../storage/preferences';
import { useCloudSync } from './useCloudSync';

describe('useCloudSync', () => {
  it('stays local when repository is null', () => {
    const empty = createEmptyCloudDataset();
    const { result } = renderHook(() =>
      useCloudSync({
        repository: null,
        trackerState: empty.tracker,
        moodState: empty.mood,
        stressState: empty.stress,
        migraineState: empty.migraine,
        journalState: empty.journal,
        preferences: empty.preferences,
        onHydrate: vi.fn(),
      })
    );
    expect(result.current.syncStatus).toBe('local');
    expect(result.current.importStatus).toBe('none');
  });

  it('offers one-click import, handles dismiss and failed upload without losing local data', async () => {
    const empty = createEmptyCloudDataset();
    const repo = createMockCloudRepository(empty, true);
    const storage = memoryStorage({
      [STORAGE_KEY]: JSON.stringify(seedWaterAndRun()),
    });

    const failingUpsert = vi.spyOn(repo, 'upsertAll').mockResolvedValueOnce(err('offline'));

    const { result } = renderHook(() =>
      useCloudSync({
        repository: repo,
        storage,
        trackerState: empty.tracker,
        moodState: empty.mood,
        stressState: empty.stress,
        migraineState: empty.migraine,
        journalState: empty.journal,
        preferences: empty.preferences,
        onHydrate: vi.fn(),
      })
    );

    await waitFor(() => {
      expect(result.current.importStatus).toBe('offered');
    });

    await act(async () => {
      const failRes = await result.current.importLocalData();
      expect(failRes.ok).toBe(false);
    });
    expect(failingUpsert).toHaveBeenCalledTimes(1);
    expect(result.current.importStatus).toBe('offered');
    expect(result.current.syncStatus).toBe('error');
    expect(storage.getItem(STORAGE_KEY)).toBeTruthy();

    await act(async () => {
      const res = await result.current.importLocalData();
      expect(res.ok).toBe(true);
    });

    expect(result.current.importStatus).toBe('done');
    expect(repo.getStored().tracker.habits).toHaveLength(2);

    act(() => {
      result.current.dismissImport();
    });
    expect(result.current.importStatus).toBe('dismissed');
  });

  it('hydrates authoritative cloud state, refreshes on Realtime events, and surfaces Realtime fetch errors', async () => {
    const emptyTracker = createEmptyCloudDataset().tracker;
    const initial = createEmptyCloudDataset();
    initial.tracker = seedWaterAndRun();
    const repo = createMockCloudRepository(initial, false);
    const onHydrate = vi.fn();

    const { result } = renderHook(() =>
      useCloudSync({
        repository: repo,
        trackerState: emptyTracker,
        moodState: initial.mood,
        stressState: initial.stress,
        migraineState: initial.migraine,
        journalState: initial.journal,
        preferences: initial.preferences,
        onHydrate,
      })
    );

    await waitFor(() => {
      expect(onHydrate).toHaveBeenCalledTimes(1);
    });

    act(() => {
      repo.emitRemoteChange('habits');
    });

    await waitFor(
      () => {
        expect(onHydrate).toHaveBeenCalledTimes(2);
      },
      { timeout: 2500 }
    );

    vi.spyOn(repo, 'fetchAll').mockResolvedValueOnce(err('network dropped'));
    act(() => {
      repo.emitRemoteChange('habits');
    });

    await waitFor(
      () => {
        expect(result.current.syncStatus).toBe('error');
        expect(result.current.syncError).toContain('network dropped');
      },
      { timeout: 2500 }
    );
  });

  it('retains failed incremental writes for retrySync without losing updates and handles replaceCloudDataset errors', async () => {
    const initial = createEmptyCloudDataset();
    const repo = createMockCloudRepository(initial, false);
    const syncSpy = vi
      .spyOn(repo, 'syncTracker')
      .mockResolvedValueOnce(err('temporary failure'))
      .mockResolvedValueOnce(ok(undefined));

    const updatedTracker = seedWaterAndRun();
    const { result, rerender } = renderHook(
      ({ tracker }) =>
        useCloudSync({
          repository: repo,
          trackerState: tracker,
          moodState: initial.mood,
          stressState: initial.stress,
          migraineState: initial.migraine,
          journalState: initial.journal,
          preferences: initial.preferences,
          onHydrate: vi.fn(),
        }),
      { initialProps: { tracker: initial.tracker } }
    );

    await waitFor(() => {
      expect(result.current.syncStatus).toBe('synced');
    });

    rerender({ tracker: updatedTracker });
    await waitFor(() => {
      expect(result.current.syncStatus).toBe('error');
      expect(result.current.syncError).toContain('temporary failure');
    });
    expect(syncSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      const retryRes = await result.current.retrySync();
      expect(retryRes.ok).toBe(true);
    });
    expect(syncSpy).toHaveBeenCalledTimes(2);
    expect(result.current.syncStatus).toBe('synced');

    vi.spyOn(repo, 'replaceAll').mockResolvedValueOnce(err('rpc missing'));
    await act(async () => {
      const replaceRes = await result.current.replaceCloudDataset(initial);
      expect(replaceRes.ok).toBe(false);
    });
    expect(result.current.syncStatus).toBe('error');
    expect(result.current.syncError).toContain('rpc missing');
  });
});
