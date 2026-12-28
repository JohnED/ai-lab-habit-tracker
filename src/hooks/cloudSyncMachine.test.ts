import { describe, expect, it } from 'vitest';
import { createEmptyCloudDataset, seedWaterAndRun } from '../test/helpers';
import {
  applyConfirmedSlices,
  createInitialCloudSyncMachine,
  datasetsEqual,
  hasChangedSlices,
  preferencesEqual,
  selectCloudSyncView,
  transitionCloudSync,
} from './cloudSyncMachine';

describe('cloudSyncMachine helpers', () => {
  it('compares preferences and datasets accurately', () => {
    const a = createEmptyCloudDataset();
    const b = { ...a, preferences: { ...a.preferences } };
    expect(preferencesEqual(a.preferences, b.preferences)).toBe(true);
    expect(datasetsEqual(a, b)).toBe(true);
    expect(hasChangedSlices(a, b)).toBe(false);

    const c = { ...a, tracker: seedWaterAndRun() };
    expect(datasetsEqual(a, c)).toBe(false);
    expect(hasChangedSlices(a, c)).toBe(true);
  });

  it('applies only confirmed slices without mutating previous dataset', () => {
    const prev = createEmptyCloudDataset();
    const next = {
      ...prev,
      tracker: seedWaterAndRun(),
      preferences: { ...prev.preferences, theme: 'light' as const },
    };

    expect(applyConfirmedSlices(prev, next, [])).toBe(prev);

    const partial = applyConfirmedSlices(prev, next, ['preferences']);
    expect(partial.preferences).toBe(next.preferences);
    expect(partial.tracker).toBe(prev.tracker);
    expect(prev.preferences.theme).not.toBe('light');
  });
});

describe('transitionCloudSync', () => {
  it('transitions from local -> hydrating -> hydrate_error -> hydrating -> ready', () => {
    const empty = createEmptyCloudDataset();
    const seeded = { ...empty, tracker: seedWaterAndRun() };

    const initial = createInitialCloudSyncMachine(false);
    expect(selectCloudSyncView(initial)).toEqual({
      syncStatus: 'local',
      syncError: null,
      importStatus: 'none',
    });

    const hydrating = transitionCloudSync(initial, { type: 'START_HYDRATE', localSnapshot: empty });
    expect(hydrating.phase).toBe('hydrating');
    expect(hydrating.epoch).toBe(1);
    expect(selectCloudSyncView(hydrating)).toEqual({
      syncStatus: 'syncing',
      syncError: null,
      importStatus: 'none',
    });

    const failed = transitionCloudSync(hydrating, {
      type: 'HYDRATE_FAILED',
      epoch: 1,
      error: 'network down',
    });
    expect(failed.phase).toBe('hydrate_error');
    expect(selectCloudSyncView(failed)).toEqual({
      syncStatus: 'error',
      syncError: 'network down',
      importStatus: 'none',
    });

    const retrying = transitionCloudSync(failed, { type: 'START_RETRY_HYDRATE' });
    expect(retrying.phase).toBe('hydrating');
    expect(retrying.epoch).toBe(1);

    const ready = transitionCloudSync(retrying, {
      type: 'HYDRATE_SUCCEEDED',
      epoch: 1,
      dataset: seeded,
      isEmpty: false,
      hasLocalData: false,
      preHydrateEcho: empty,
    });
    expect(ready.phase).toBe('ready');
    if (ready.phase === 'ready') {
      expect(ready.lastSynced).toBe(seeded);
      expect(ready.preHydrateEcho).toBe(empty);
    }
    expect(selectCloudSyncView(ready)).toEqual({
      syncStatus: 'synced',
      syncError: null,
      importStatus: 'none',
    });
  });

  it('handles import_offered -> importing -> import_offered (error) -> importing -> ready -> dismissed', () => {
    const empty = createEmptyCloudDataset();
    const localData = { ...empty, tracker: seedWaterAndRun() };

    const hydrating = createInitialCloudSyncMachine(true, localData);
    const offered = transitionCloudSync(hydrating, {
      type: 'HYDRATE_SUCCEEDED',
      epoch: 0,
      dataset: empty,
      isEmpty: true,
      hasLocalData: true,
    });
    expect(offered.phase).toBe('import_offered');
    expect(selectCloudSyncView(offered)).toEqual({
      syncStatus: 'synced',
      syncError: null,
      importStatus: 'offered',
    });

    const importing = transitionCloudSync(offered, { type: 'START_IMPORT' });
    expect(importing.phase).toBe('importing');
    expect(selectCloudSyncView(importing)).toEqual({
      syncStatus: 'syncing',
      syncError: null,
      importStatus: 'importing',
    });

    const importFailed = transitionCloudSync(importing, {
      type: 'IMPORT_FAILED',
      epoch: 0,
      error: 'offline',
    });
    expect(importFailed.phase).toBe('import_offered');
    expect(selectCloudSyncView(importFailed)).toEqual({
      syncStatus: 'error',
      syncError: 'offline',
      importStatus: 'offered',
    });

    const retryImport = transitionCloudSync(importFailed, { type: 'START_IMPORT' });
    const done = transitionCloudSync(retryImport, {
      type: 'IMPORT_SUCCEEDED',
      epoch: 0,
      applied: localData,
      preHydrateEcho: empty,
    });
    expect(done.phase).toBe('ready');
    expect(selectCloudSyncView(done)).toEqual({
      syncStatus: 'synced',
      syncError: null,
      importStatus: 'done',
    });

    const dismissedAfterDone = transitionCloudSync(done, { type: 'DISMISS_IMPORT' });
    expect(dismissedAfterDone.phase).toBe('ready');
    if (dismissedAfterDone.phase === 'ready') {
      expect(dismissedAfterDone.lastSynced).toBe(localData);
      expect(dismissedAfterDone.preHydrateEcho).toBe(empty);
    }
    expect(selectCloudSyncView(dismissedAfterDone)).toEqual({
      syncStatus: 'synced',
      syncError: null,
      importStatus: 'dismissed',
    });
  });

  it('handles DISMISS_IMPORT directly from import_offered', () => {
    const empty = createEmptyCloudDataset();
    const localData = { ...empty, tracker: seedWaterAndRun() };
    const hydrating = createInitialCloudSyncMachine(true, localData);
    const offered = transitionCloudSync(hydrating, {
      type: 'HYDRATE_SUCCEEDED',
      epoch: 0,
      dataset: empty,
      isEmpty: true,
      hasLocalData: true,
    });

    const dismissed = transitionCloudSync(offered, { type: 'DISMISS_IMPORT' });
    expect(dismissed.phase).toBe('ready');
    if (dismissed.phase === 'ready') {
      expect(dismissed.lastSynced).toBe(empty);
      expect(dismissed.preHydrateEcho).toBeNull();
    }
    expect(selectCloudSyncView(dismissed)).toEqual({
      syncStatus: 'synced',
      syncError: null,
      importStatus: 'dismissed',
    });
  });

  it('rejects stale epoch events and ignores invalid phase transitions', () => {
    const empty = createEmptyCloudDataset();
    const hydrating = createInitialCloudSyncMachine(true, empty);
    const ready = transitionCloudSync(hydrating, {
      type: 'HYDRATE_SUCCEEDED',
      epoch: 0,
      dataset: empty,
      isEmpty: false,
      hasLocalData: false,
    });
    const reset = transitionCloudSync(ready, { type: 'RESET_LOCAL' });
    expect(reset).toEqual({ phase: 'local', epoch: 1 });

    // Stale epoch against a new hydrating generation.
    const nextHydrating = transitionCloudSync(reset, {
      type: 'START_HYDRATE',
      localSnapshot: empty,
    });
    expect(nextHydrating.epoch).toBe(2);
    expect(
      transitionCloudSync(nextHydrating, {
        type: 'HYDRATE_FAILED',
        epoch: 0,
        error: 'stale',
      })
    ).toBe(nextHydrating);
    expect(transitionCloudSync(nextHydrating, { type: 'START_IMPORT' })).toBe(nextHydrating);
    expect(transitionCloudSync(nextHydrating, { type: 'DISMISS_IMPORT' })).toBe(nextHydrating);
    expect(transitionCloudSync(nextHydrating, { type: 'START_REPLACE', dataset: empty })).toBe(
      nextHydrating
    );
    expect(transitionCloudSync(nextHydrating, { type: 'START_RETRY_HYDRATE' })).toBe(nextHydrating);
  });

  it('advances only confirmed slices on partial PUSH_SETTLED and clears preHydrateEcho', () => {
    const empty = createEmptyCloudDataset();
    const next = {
      ...empty,
      tracker: seedWaterAndRun(),
      preferences: { ...empty.preferences, theme: 'light' as const },
    };

    const hydrating = createInitialCloudSyncMachine(true, empty);
    const ready = transitionCloudSync(hydrating, {
      type: 'HYDRATE_SUCCEEDED',
      epoch: 0,
      dataset: empty,
      isEmpty: false,
      hasLocalData: false,
      preHydrateEcho: empty,
    });

    const cleared = transitionCloudSync(ready, { type: 'CLEAR_PRE_HYDRATE_ECHO', epoch: 0 });
    expect(cleared.phase).toBe('ready');
    if (cleared.phase === 'ready') {
      expect(cleared.preHydrateEcho).toBeNull();
    }
    expect(transitionCloudSync(cleared, { type: 'CLEAR_PRE_HYDRATE_ECHO', epoch: 0 })).toBe(
      cleared
    );

    const pushing = transitionCloudSync(cleared, { type: 'PUSH_STARTED', epoch: 0 });
    expect(selectCloudSyncView(pushing)).toEqual({
      syncStatus: 'syncing',
      syncError: null,
      importStatus: 'none',
    });

    const partial = transitionCloudSync(pushing, {
      type: 'PUSH_SETTLED',
      epoch: 0,
      next,
      confirmedSlices: ['preferences'],
      error: 'tracker failed',
    });
    expect(partial.phase).toBe('ready');
    if (partial.phase === 'ready') {
      expect(partial.lastSynced.preferences).toBe(next.preferences);
      expect(partial.lastSynced.tracker).toBe(empty.tracker);
    }
    expect(selectCloudSyncView(partial)).toEqual({
      syncStatus: 'error',
      syncError: 'tracker failed',
      importStatus: 'none',
    });
  });

  it('suppresses Realtime events during replacing and handles replace success/failure', () => {
    const empty = createEmptyCloudDataset();
    const replacement = { ...empty, tracker: seedWaterAndRun() };

    const ready = transitionCloudSync(createInitialCloudSyncMachine(true, empty), {
      type: 'HYDRATE_SUCCEEDED',
      epoch: 0,
      dataset: empty,
      isEmpty: false,
      hasLocalData: false,
    });

    const replacing = transitionCloudSync(ready, { type: 'START_REPLACE', dataset: replacement });
    expect(replacing.phase).toBe('replacing');
    expect(selectCloudSyncView(replacing)).toEqual({
      syncStatus: 'syncing',
      syncError: null,
      importStatus: 'none',
    });

    expect(
      transitionCloudSync(replacing, {
        type: 'REALTIME_SUCCEEDED',
        epoch: 0,
        applied: replacement,
        preHydrateEcho: empty,
      })
    ).toBe(replacing);
    expect(
      transitionCloudSync(replacing, {
        type: 'REALTIME_FAILED',
        epoch: 0,
        error: 'ignored',
      })
    ).toBe(replacing);

    const replaceFailed = transitionCloudSync(replacing, {
      type: 'REPLACE_FAILED',
      epoch: 0,
      error: 'rpc error',
    });
    expect(replaceFailed.phase).toBe('replace_error');
    expect(
      transitionCloudSync(replaceFailed, {
        type: 'REALTIME_SUCCEEDED',
        epoch: 0,
        applied: empty,
        preHydrateEcho: empty,
      })
    ).toBe(replaceFailed);
    expect(selectCloudSyncView(replaceFailed)).toEqual({
      syncStatus: 'error',
      syncError: 'rpc error',
      importStatus: 'none',
    });

    const replacingAgain = transitionCloudSync(replaceFailed, {
      type: 'START_REPLACE',
      dataset: replacement,
    });
    const replaceSucceeded = transitionCloudSync(replacingAgain, {
      type: 'REPLACE_SUCCEEDED',
      epoch: 0,
      dataset: replacement,
    });
    expect(replaceSucceeded.phase).toBe('ready');
    if (replaceSucceeded.phase === 'ready') {
      expect(replaceSucceeded.lastSynced).toBe(replacement);
    }
    expect(selectCloudSyncView(replaceSucceeded)).toEqual({
      syncStatus: 'synced',
      syncError: null,
      importStatus: 'none',
    });
  });
});
