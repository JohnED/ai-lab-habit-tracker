import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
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

  it('offers one-click import when cloud is empty and localStorage has legacy data', async () => {
    const empty = createEmptyCloudDataset();
    const repo = createMockCloudRepository(empty, true);
    const storage = memoryStorage({
      [STORAGE_KEY]: JSON.stringify(seedWaterAndRun()),
    });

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
      const res = await result.current.importLocalData();
      expect(res.ok).toBe(true);
    });

    expect(result.current.importStatus).toBe('done');
    expect(repo.getStored().tracker.habits).toHaveLength(2);
  });

  it('hydrates authoritative cloud state and refreshes on Realtime events', async () => {
    const initial = createEmptyCloudDataset();
    initial.tracker = seedWaterAndRun();
    const repo = createMockCloudRepository(initial, false);
    const onHydrate = vi.fn();

    renderHook(() =>
      useCloudSync({
        repository: repo,
        trackerState: createEmptyCloudDataset().tracker,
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

    await waitFor(() => {
      expect(onHydrate).toHaveBeenCalledTimes(2);
    });
  });
});
