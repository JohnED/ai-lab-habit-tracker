import { useCallback, useEffect, useRef, useState } from 'react';
import {
  err,
  ok,
  type BackupPreferencesSnapshot,
  type JournalState,
  type MigraineState,
  type MoodState,
  type Result,
  type StressState,
  type TrackerState,
} from '../domain/habits';
import type { CloudDataset, CloudRepository } from '../storage/cloudRepository';
import { hasLocalDataset, readLocalDataset } from '../storage/legacyImport';
import type { StorageLike } from '../storage/preferences';
import {
  type CloudSyncEvent,
  type CloudSyncMachine,
  type CloudSyncSlice,
  type CloudSyncStatus,
  type LegacyImportStatus,
  createInitialCloudSyncMachine,
  datasetsEqual,
  hasChangedSlices,
  preferencesEqual,
  selectCloudSyncView,
  transitionCloudSync,
} from './cloudSyncMachine';

export type { CloudSyncStatus, LegacyImportStatus };

export interface UseCloudSyncOptions {
  repository: CloudRepository | null;
  storage?: StorageLike | null;
  trackerState: TrackerState;
  moodState: MoodState;
  stressState: StressState;
  migraineState: MigraineState;
  journalState: JournalState;
  preferences: BackupPreferencesSnapshot;
  onHydrate: (dataset: CloudDataset) => CloudDataset | void;
}

export interface CloudSyncState {
  syncStatus: CloudSyncStatus;
  syncError: string | null;
  importStatus: LegacyImportStatus;
  importLocalData: () => Promise<Result<void>>;
  dismissImport: () => void;
  retrySync: () => Promise<Result<void>>;
  replaceCloudDataset: (dataset: CloudDataset) => Promise<Result<void>>;
}

const REALTIME_DEBOUNCE_MS = 350;

interface PushDiffOutcome {
  confirmedSlices: CloudSyncSlice[];
  error: string | null;
}

export function useCloudSync({
  repository,
  storage,
  trackerState,
  moodState,
  stressState,
  migraineState,
  journalState,
  preferences,
  onHydrate,
}: UseCloudSyncOptions): CloudSyncState {
  const initialDataset: CloudDataset = {
    tracker: trackerState,
    mood: moodState,
    stress: stressState,
    migraine: migraineState,
    journal: journalState,
    preferences,
  };

  const [machine, setMachine] = useState<CloudSyncMachine>(() =>
    createInitialCloudSyncMachine(repository !== null, initialDataset)
  );
  const machineRef = useRef<CloudSyncMachine>(machine);
  const onHydrateRef = useRef(onHydrate);
  const latestDatasetRef = useRef<CloudDataset>(initialDataset);

  const dispatch = useCallback((event: CloudSyncEvent) => {
    const next = transitionCloudSync(machineRef.current, event);
    if (next === machineRef.current) return;
    machineRef.current = next;
    setMachine(next);
  }, []);

  useEffect(() => {
    onHydrateRef.current = onHydrate;
  }, [onHydrate]);

  useEffect(() => {
    latestDatasetRef.current = {
      tracker: trackerState,
      mood: moodState,
      stress: stressState,
      migraine: migraineState,
      journal: journalState,
      preferences,
    };
  }, [trackerState, moodState, stressState, migraineState, journalState, preferences]);

  const pushDiff = useCallback(
    async (
      repo: CloudRepository,
      next: CloudDataset,
      prev: CloudDataset
    ): Promise<PushDiffOutcome> => {
      const updates: Array<{
        slice: CloudSyncSlice;
        promise: Promise<Result<void>>;
      }> = [];

      if (next.tracker !== prev.tracker) {
        updates.push({ slice: 'tracker', promise: repo.syncTracker(next.tracker, prev.tracker) });
      }
      if (next.mood !== prev.mood) {
        updates.push({ slice: 'mood', promise: repo.syncMood(next.mood, prev.mood) });
      }
      if (next.stress !== prev.stress) {
        updates.push({ slice: 'stress', promise: repo.syncStress(next.stress, prev.stress) });
      }
      if (next.migraine !== prev.migraine) {
        updates.push({
          slice: 'migraine',
          promise: repo.syncMigraine(next.migraine, prev.migraine),
        });
      }
      if (next.journal !== prev.journal) {
        updates.push({ slice: 'journal', promise: repo.syncJournal(next.journal, prev.journal) });
      }
      if (!preferencesEqual(next.preferences, prev.preferences)) {
        updates.push({ slice: 'preferences', promise: repo.syncPreferences(next.preferences) });
      }

      if (updates.length === 0) {
        return { confirmedSlices: [], error: null };
      }

      const settled = await Promise.all(
        updates.map(async (item) => ({ slice: item.slice, res: await item.promise }))
      );

      const confirmedSlices: CloudSyncSlice[] = [];
      let error: string | null = null;
      for (const item of settled) {
        if (item.res.ok) {
          confirmedSlices.push(item.slice);
        } else if (error === null) {
          error = item.res.error;
        }
      }

      return { confirmedSlices, error };
    },
    []
  );

  // Initial authoritative fetch + Realtime subscription when signed in.
  useEffect(() => {
    if (!repository) {
      dispatch({ type: 'RESET_LOCAL' });
      return;
    }

    let cancelled = false;
    let debounceTimer: number | undefined;

    const loadInitial = async () => {
      const localSnapshot = readLocalDataset(storage);
      dispatch({ type: 'START_HYDRATE', localSnapshot });
      const epoch = machineRef.current.epoch;

      const res = await repository.fetchAll();
      if (cancelled || machineRef.current.epoch !== epoch) return;
      if (!res.ok) {
        dispatch({ type: 'HYDRATE_FAILED', epoch, error: res.error });
        return;
      }

      const hasLocalData = hasLocalDataset(localSnapshot);
      if (res.value.isEmpty && hasLocalData) {
        dispatch({
          type: 'HYDRATE_SUCCEEDED',
          epoch,
          dataset: res.value.dataset,
          isEmpty: true,
          hasLocalData: true,
        });
      } else {
        const preHydrateEcho = latestDatasetRef.current;
        const applied = onHydrateRef.current(res.value.dataset) ?? res.value.dataset;
        dispatch({
          type: 'HYDRATE_SUCCEEDED',
          epoch,
          dataset: applied,
          isEmpty: res.value.isEmpty,
          hasLocalData,
          preHydrateEcho,
        });
      }
    };

    void loadInitial();

    const unsubscribe = repository.subscribe(() => {
      if (debounceTimer !== undefined) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        if (machineRef.current.phase !== 'ready') return;
        void (async () => {
          const epoch = machineRef.current.epoch;
          const res = await repository.fetchAll();
          if (
            cancelled ||
            machineRef.current.phase !== 'ready' ||
            machineRef.current.epoch !== epoch
          ) {
            return;
          }
          if (!res.ok) {
            dispatch({ type: 'REALTIME_FAILED', epoch, error: res.error });
            return;
          }
          const preHydrateEcho = latestDatasetRef.current;
          const applied = onHydrateRef.current(res.value.dataset) ?? res.value.dataset;
          dispatch({
            type: 'REALTIME_SUCCEEDED',
            epoch,
            applied,
            preHydrateEcho,
          });
        })();
      }, REALTIME_DEBOUNCE_MS);
    });

    return () => {
      cancelled = true;
      if (debounceTimer !== undefined) {
        window.clearTimeout(debounceTimer);
      }
      unsubscribe();
    };
  }, [repository, storage, dispatch]);

  const view = selectCloudSyncView(machine);

  // Incremental diff sync after initial hydration.
  useEffect(() => {
    const current = machineRef.current;
    if (!repository || current.phase !== 'ready') {
      return;
    }

    const next: CloudDataset = {
      tracker: trackerState,
      mood: moodState,
      stress: stressState,
      migraine: migraineState,
      journal: journalState,
      preferences,
    };

    // Never push stale pre-hydration props back over a freshly hydrated/imported cloud dataset.
    if (current.preHydrateEcho) {
      if (datasetsEqual(next, current.preHydrateEcho)) {
        return;
      }
      dispatch({ type: 'CLEAR_PRE_HYDRATE_ECHO', epoch: current.epoch });
    }

    const prev = current.lastSynced;
    if (!hasChangedSlices(next, prev)) {
      return;
    }

    const epoch = current.epoch;
    let cancelled = false;
    void Promise.resolve().then(async () => {
      if (cancelled || machineRef.current.phase !== 'ready' || machineRef.current.epoch !== epoch) {
        return;
      }
      dispatch({ type: 'PUSH_STARTED', epoch });
      const { confirmedSlices, error } = await pushDiff(repository, next, prev);
      if (cancelled) return;
      dispatch({ type: 'PUSH_SETTLED', epoch, next, confirmedSlices, error });
    });

    return () => {
      cancelled = true;
    };
  }, [
    repository,
    machine.phase,
    view.importStatus,
    trackerState,
    moodState,
    stressState,
    migraineState,
    journalState,
    preferences,
    pushDiff,
    dispatch,
  ]);

  const retrySync = useCallback(async (): Promise<Result<void>> => {
    if (!repository) return ok(undefined);
    const current = machineRef.current;

    if (current.phase === 'hydrate_error' || current.phase === 'hydrating') {
      if (current.phase === 'hydrate_error') {
        dispatch({ type: 'START_RETRY_HYDRATE' });
      }
      const epoch = machineRef.current.epoch;
      const res = await repository.fetchAll();
      if (!res.ok) {
        dispatch({ type: 'HYDRATE_FAILED', epoch, error: res.error });
        return res;
      }
      const preHydrateEcho = latestDatasetRef.current;
      const applied = onHydrateRef.current(res.value.dataset) ?? res.value.dataset;
      dispatch({
        type: 'HYDRATE_SUCCEEDED',
        epoch,
        dataset: applied,
        isEmpty: false,
        hasLocalData: false,
        preHydrateEcho,
      });
      return ok(undefined);
    }

    if (current.phase !== 'ready') {
      return ok(undefined);
    }

    const epoch = current.epoch;
    const next = latestDatasetRef.current;
    const prev = current.lastSynced;
    dispatch({ type: 'PUSH_STARTED', epoch });
    const { confirmedSlices, error } = await pushDiff(repository, next, prev);
    dispatch({ type: 'PUSH_SETTLED', epoch, next, confirmedSlices, error });
    return error !== null ? err(error) : ok(undefined);
  }, [repository, pushDiff, dispatch]);

  const importLocalData = useCallback(async (): Promise<Result<void>> => {
    if (!repository) return err('Cloud sync is not connected.');
    const current = machineRef.current;
    const dataset =
      current.phase === 'import_offered' ||
      current.phase === 'importing' ||
      current.phase === 'hydrating' ||
      current.phase === 'hydrate_error'
        ? current.localSnapshot
        : readLocalDataset(storage);
    const epoch = current.epoch;
    dispatch({ type: 'START_IMPORT' });

    const res = await repository.upsertAll(dataset);
    if (!res.ok) {
      dispatch({ type: 'IMPORT_FAILED', epoch, error: res.error });
      return res;
    }

    const preHydrateEcho = latestDatasetRef.current;
    const applied = onHydrateRef.current(dataset) ?? dataset;
    dispatch({ type: 'IMPORT_SUCCEEDED', epoch, applied, preHydrateEcho });
    return ok(undefined);
  }, [repository, storage, dispatch]);

  const dismissImport = useCallback(() => {
    dispatch({ type: 'DISMISS_IMPORT' });
  }, [dispatch]);

  const replaceCloudDataset = useCallback(
    async (dataset: CloudDataset): Promise<Result<void>> => {
      if (!repository) return ok(undefined);
      const current = machineRef.current;
      if (current.phase !== 'ready') return ok(undefined);
      const epoch = current.epoch;
      dispatch({ type: 'START_REPLACE' });
      const res = await repository.replaceAll(dataset);
      if (!res.ok) {
        dispatch({ type: 'REPLACE_FAILED', epoch, error: res.error });
        return res;
      }
      dispatch({ type: 'REPLACE_SUCCEEDED', epoch, dataset });
      return ok(undefined);
    },
    [repository, dispatch]
  );

  return {
    syncStatus: repository ? view.syncStatus : 'local',
    syncError: repository ? view.syncError : null,
    importStatus: repository ? view.importStatus : 'none',
    importLocalData,
    dismissImport,
    retrySync,
    replaceCloudDataset,
  };
}
