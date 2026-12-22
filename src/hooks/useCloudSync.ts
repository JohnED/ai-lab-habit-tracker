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
  onHydrate: (dataset: CloudDataset) => void;
}

export interface CloudSyncState {
  syncStatus: CloudSyncStatus;
  syncError: string | null;
  importStatus: LegacyImportStatus;
  importLocalData: () => Promise<Result<void>>;
  dismissImport: () => void;
  replaceCloudDataset: (dataset: CloudDataset) => Promise<Result<void>>;
}

const REALTIME_DEBOUNCE_MS = 350;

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
  const applyingRemoteRef = useRef(false);
  const lastSyncedRef = useRef<CloudDataset | null>(null);
  const pendingLocalRef = useRef<CloudDataset | null>(null);

  useEffect(() => {
    onHydrateRef.current = onHydrate;
  }, [onHydrate]);

  const applyAuthoritative = useCallback((dataset: CloudDataset) => {
    applyingRemoteRef.current = true;
    lastSyncedRef.current = dataset;
    onHydrateRef.current(dataset);
    window.setTimeout(() => {
      applyingRemoteRef.current = false;
    }, 0);
  }, []);

  // Initial authoritative fetch + Realtime subscription when signed in.
  useEffect(() => {
    if (!repository) {
      hydratedRef.current = false;
      lastSyncedRef.current = null;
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
        void (async () => {
          const res = await repository.fetchAll();
          if (cancelled || !res.ok) return;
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

  // Incremental diff sync after initial hydration (suppressed while applying remote snapshots).
  useEffect(() => {
    if (
      !repository ||
      !hydratedRef.current ||
      applyingRemoteRef.current ||
      !lastSyncedRef.current
    ) {
      return;
    }
    if (rawImportStatus === 'offered' || rawImportStatus === 'importing') {
      return;
    }

    const prev = lastSyncedRef.current;
    const next: CloudDataset = {
      tracker: trackerState,
      mood: moodState,
      stress: stressState,
      migraine: migraineState,
      journal: journalState,
      preferences,
    };

    const tasks: Promise<Result<void>>[] = [];
    if (next.tracker !== prev.tracker)
      tasks.push(repository.syncTracker(next.tracker, prev.tracker));
    if (next.mood !== prev.mood) tasks.push(repository.syncMood(next.mood, prev.mood));
    if (next.stress !== prev.stress) tasks.push(repository.syncStress(next.stress, prev.stress));
    if (next.migraine !== prev.migraine)
      tasks.push(repository.syncMigraine(next.migraine, prev.migraine));
    if (next.journal !== prev.journal)
      tasks.push(repository.syncJournal(next.journal, prev.journal));
    if (JSON.stringify(next.preferences) !== JSON.stringify(prev.preferences)) {
      tasks.push(repository.syncPreferences(next.preferences));
    }

    if (tasks.length === 0) return;

    lastSyncedRef.current = next;
    let cancelled = false;

    void Promise.resolve().then(async () => {
      if (cancelled) return;
      setSyncStatus('syncing');
      const results = await Promise.all(tasks);
      if (cancelled) return;
      const failed = results.find((r) => !r.ok);
      if (failed && !failed.ok) {
        setSyncStatus('error');
        setSyncError(failed.error);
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
  ]);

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
      setSyncStatus('syncing');
      setSyncError(null);
      const res = await repository.replaceAll(dataset);
      if (!res.ok) {
        setSyncStatus('error');
        setSyncError(res.error);
        return res;
      }
      lastSyncedRef.current = dataset;
      setSyncStatus('synced');
      return ok(undefined);
    },
    [repository]
  );

  return {
    syncStatus: repository ? rawSyncStatus : 'local',
    syncError: repository ? rawSyncError : null,
    importStatus: repository ? rawImportStatus : 'none',
    importLocalData,
    dismissImport,
    replaceCloudDataset,
  };
}
