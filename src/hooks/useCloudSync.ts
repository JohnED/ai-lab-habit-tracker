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

export type CloudSyncStatus = 'local' | 'syncing' | 'synced' | 'error';

export type LegacyImportStatus = 'none' | 'offered' | 'importing' | 'done' | 'dismissed';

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

function preferencesEqual(a: BackupPreferencesSnapshot, b: BackupPreferencesSnapshot): boolean {
  return a.theme === b.theme && a.groupByCategory === b.groupByCategory;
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
  const [rawSyncStatus, setSyncStatus] = useState<CloudSyncStatus>('syncing');
  const [rawSyncError, setSyncError] = useState<string | null>(null);
  const [rawImportStatus, setImportStatus] = useState<LegacyImportStatus>('none');

  const onHydrateRef = useRef(onHydrate);
  const hydratedRef = useRef(false);
  const replaceInFlightRef = useRef(false);
  const lastSyncedRef = useRef<CloudDataset | null>(null);
  const lastPreHydrateRef = useRef<CloudDataset | null>(null);
  const pendingLocalRef = useRef<CloudDataset | null>(null);
  const latestDatasetRef = useRef<CloudDataset>({
    tracker: trackerState,
    mood: moodState,
    stress: stressState,
    migraine: migraineState,
    journal: journalState,
    preferences,
  });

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

  const applyAuthoritative = useCallback((dataset: CloudDataset) => {
    lastPreHydrateRef.current = latestDatasetRef.current;
    const applied = onHydrateRef.current(dataset);
    lastSyncedRef.current = applied ?? dataset;
  }, []);

  const pushDiff = useCallback(
    async (
      repo: CloudRepository,
      next: CloudDataset,
      prev: CloudDataset
    ): Promise<Result<void>> => {
      const updates: Array<{
        slice: keyof CloudDataset;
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
        return ok(undefined);
      }

      const settled = await Promise.all(
        updates.map(async (item) => ({ slice: item.slice, res: await item.promise }))
      );

      // Advance lastSyncedRef strictly for slices confirmed saved by the server.
      const confirmed: CloudDataset = { ...prev };
      let firstError: string | null = null;
      for (const item of settled) {
        if (item.res.ok) {
          if (item.slice === 'tracker') confirmed.tracker = next.tracker;
          else if (item.slice === 'mood') confirmed.mood = next.mood;
          else if (item.slice === 'stress') confirmed.stress = next.stress;
          else if (item.slice === 'migraine') confirmed.migraine = next.migraine;
          else if (item.slice === 'journal') confirmed.journal = next.journal;
          else if (item.slice === 'preferences') confirmed.preferences = next.preferences;
        } else if (firstError === null) {
          firstError = item.res.error;
        }
      }

      lastSyncedRef.current = confirmed;
      return firstError !== null ? err(firstError) : ok(undefined);
    },
    []
  );

  // Initial authoritative fetch + Realtime subscription when signed in.
  useEffect(() => {
    if (!repository) {
      hydratedRef.current = false;
      replaceInFlightRef.current = false;
      lastSyncedRef.current = null;
      lastPreHydrateRef.current = null;
      return;
    }

    let cancelled = false;
    let debounceTimer: number | undefined;
    hydratedRef.current = false;

    const loadInitial = async () => {
      setSyncStatus('syncing');
      const localSnapshot = readLocalDataset(storage);
      pendingLocalRef.current = localSnapshot;

      const res = await repository.fetchAll();
      if (cancelled) return;
      if (!res.ok) {
        setSyncStatus('error');
        setSyncError(res.error);
        return;
      }

      hydratedRef.current = true;
      setSyncError(null);
      if (res.value.isEmpty && hasLocalDataset(localSnapshot)) {
        lastSyncedRef.current = res.value.dataset;
        setImportStatus('offered');
        setSyncStatus('synced');
      } else {
        setImportStatus('none');
        applyAuthoritative(res.value.dataset);
        setSyncStatus('synced');
      }
    };

    void loadInitial();

    const unsubscribe = repository.subscribe(() => {
      if (debounceTimer !== undefined) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        if (replaceInFlightRef.current) return;
        void (async () => {
          const res = await repository.fetchAll();
          if (cancelled || replaceInFlightRef.current) return;
          if (!res.ok) {
            setSyncStatus('error');
            setSyncError(res.error);
            return;
          }
          applyAuthoritative(res.value.dataset);
          setSyncStatus('synced');
          setSyncError(null);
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
  }, [repository, storage, applyAuthoritative]);

  // Incremental diff sync after initial hydration.
  useEffect(() => {
    if (!repository || !hydratedRef.current || !lastSyncedRef.current) {
      return;
    }
    if (replaceInFlightRef.current) {
      return;
    }
    if (rawImportStatus === 'offered' || rawImportStatus === 'importing') {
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
    const preHydrate = lastPreHydrateRef.current;
    if (preHydrate) {
      const stillPreHydrate =
        next.tracker === preHydrate.tracker &&
        next.mood === preHydrate.mood &&
        next.stress === preHydrate.stress &&
        next.migraine === preHydrate.migraine &&
        next.journal === preHydrate.journal &&
        preferencesEqual(next.preferences, preHydrate.preferences);
      if (stillPreHydrate) {
        return;
      }
      lastPreHydrateRef.current = null;
    }

    const prev = lastSyncedRef.current;
    const hasChanges =
      next.tracker !== prev.tracker ||
      next.mood !== prev.mood ||
      next.stress !== prev.stress ||
      next.migraine !== prev.migraine ||
      next.journal !== prev.journal ||
      !preferencesEqual(next.preferences, prev.preferences);

    if (!hasChanges) return;

    let cancelled = false;
    void Promise.resolve().then(async () => {
      if (cancelled || replaceInFlightRef.current) return;
      setSyncStatus('syncing');
      const res = await pushDiff(repository, next, prev);
      if (cancelled) return;
      if (!res.ok) {
        setSyncStatus('error');
        setSyncError(res.error);
      } else {
        setSyncStatus('synced');
        setSyncError(null);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    repository,
    rawImportStatus,
    trackerState,
    moodState,
    stressState,
    migraineState,
    journalState,
    preferences,
    pushDiff,
  ]);

  const retrySync = useCallback(async (): Promise<Result<void>> => {
    if (!repository) return ok(undefined);
    setSyncStatus('syncing');
    setSyncError(null);

    if (!hydratedRef.current || !lastSyncedRef.current) {
      const res = await repository.fetchAll();
      if (!res.ok) {
        setSyncStatus('error');
        setSyncError(res.error);
        return res;
      }
      hydratedRef.current = true;
      applyAuthoritative(res.value.dataset);
      setSyncStatus('synced');
      return ok(undefined);
    }

    const res = await pushDiff(repository, latestDatasetRef.current, lastSyncedRef.current);
    if (!res.ok) {
      setSyncStatus('error');
      setSyncError(res.error);
      return res;
    }
    setSyncStatus('synced');
    return ok(undefined);
  }, [repository, applyAuthoritative, pushDiff]);

  const importLocalData = useCallback(async (): Promise<Result<void>> => {
    if (!repository) return err('Cloud sync is not connected.');
    const dataset = pendingLocalRef.current ?? readLocalDataset(storage);
    setImportStatus('importing');
    setSyncStatus('syncing');
    setSyncError(null);

    const res = await repository.upsertAll(dataset);
    if (!res.ok) {
      setImportStatus('offered');
      setSyncStatus('error');
      setSyncError(res.error);
      return res;
    }

    applyAuthoritative(dataset);
    setImportStatus('done');
    setSyncStatus('synced');
    return ok(undefined);
  }, [repository, storage, applyAuthoritative]);

  const dismissImport = useCallback(() => {
    setImportStatus('dismissed');
  }, []);

  const replaceCloudDataset = useCallback(
    async (dataset: CloudDataset): Promise<Result<void>> => {
      if (!repository) return ok(undefined);
      replaceInFlightRef.current = true;
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        const res = await repository.replaceAll(dataset);
        if (!res.ok) {
          setSyncStatus('error');
          setSyncError(res.error);
          return res;
        }
        lastSyncedRef.current = dataset;
        setSyncStatus('synced');
        return ok(undefined);
      } finally {
        replaceInFlightRef.current = false;
      }
    },
    [repository]
  );

  return {
    syncStatus: repository ? rawSyncStatus : 'local',
    syncError: repository ? rawSyncError : null,
    importStatus: repository ? rawImportStatus : 'none',
    importLocalData,
    dismissImport,
    retrySync,
    replaceCloudDataset,
  };
}
