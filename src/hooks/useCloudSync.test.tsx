import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { err, ok } from '../domain/habits';
import type { CloudDataset } from '../storage/cloudRepository';
import {
  createControlledCloudRepository,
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

    // retrySync from replace_error re-runs replaceAll (replace_user_data RPC)
    const replaceRetrySpy = vi.spyOn(repo, 'replaceAll');
    replaceRetrySpy.mockClear();
    await act(async () => {
      const retryReplaceRes = await result.current.retrySync();
      expect(retryReplaceRes.ok).toBe(true);
    });
    expect(replaceRetrySpy).toHaveBeenCalledTimes(1);
    expect(replaceRetrySpy).toHaveBeenCalledWith(initial);
    expect(result.current.syncStatus).toBe('synced');
  });

  it('serializes T0 -> T1 (add) -> T2 (delete) pushes without resurrecting deleted rows and guards Realtime during in-flight writes', async () => {
    const initial = createEmptyCloudDataset();
    const repo = createControlledCloudRepository(initial, false);
    const storage = memoryStorage();
    const onHydrate = vi.fn();

    const { result, rerender } = renderHook(
      ({ ds }: { ds: CloudDataset }) =>
        useCloudSync({
          repository: repo,
          storage,
          trackerState: ds.tracker,
          moodState: ds.mood,
          stressState: ds.stress,
          migraineState: ds.migraine,
          journalState: ds.journal,
          preferences: ds.preferences,
          onHydrate,
        }),
      { initialProps: { ds: initial } }
    );

    await waitFor(() => expect(result.current.syncStatus).toBe('synced'));

    // T1: add a habit
    const t1: CloudDataset = {
      ...initial,
      tracker: seedWaterAndRun('2026-12-01'),
    };
    rerender({ ds: t1 });

    await waitFor(() => expect(repo.pending).toHaveLength(1));
    expect(repo.pending[0].op).toBe('syncTracker');

    // Emit Realtime while T1 is still in flight — must NOT overwrite local state
    act(() => {
      repo.emitRemoteChange('habits');
    });
    expect(onHydrate).toHaveBeenCalledTimes(1);

    // T2: delete back to empty while T1 is still in flight
    const t2: CloudDataset = {
      ...initial,
      tracker: { ...t1.tracker, habits: [] },
    };
    rerender({ ds: t2 });

    // Still only 1 in-flight push (serialized!)
    expect(repo.pending).toHaveLength(1);

    // Resolve T1 -> serialized loop immediately launches T2
    await act(async () => {
      repo.resolveNext(0);
    });

    await waitFor(() => expect(repo.pending).toHaveLength(1));
    expect(repo.pending[0].op).toBe('syncTracker');

    // Resolve T2 -> final stored cloud state has 0 habits (deleted, not resurrected)
    await act(async () => {
      repo.resolveNext(0);
    });

    await waitFor(() => expect(result.current.syncStatus).toBe('synced'));
    expect(repo.getStored().tracker.habits).toHaveLength(0);
  });
});
