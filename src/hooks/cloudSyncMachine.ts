import type { BackupPreferencesSnapshot } from '../domain/habits';
import type { CloudDataset } from '../storage/cloudRepository';

export type CloudSyncStatus = 'local' | 'syncing' | 'synced' | 'error';

export type LegacyImportStatus = 'none' | 'offered' | 'importing' | 'done' | 'dismissed';

export type CloudSyncSlice = keyof CloudDataset;

export type ReadySyncState =
  | { kind: 'synced'; error: null }
  | { kind: 'syncing'; error: null }
  | { kind: 'error'; error: string };

export type CloudSyncMachine =
  | { phase: 'local'; epoch: number }
  | { phase: 'hydrating'; epoch: number; localSnapshot: CloudDataset }
  | { phase: 'hydrate_error'; epoch: number; localSnapshot: CloudDataset; error: string }
  | {
      phase: 'import_offered';
      epoch: number;
      emptyCloud: CloudDataset;
      localSnapshot: CloudDataset;
      error: string | null;
    }
  | {
      phase: 'importing';
      epoch: number;
      emptyCloud: CloudDataset;
      localSnapshot: CloudDataset;
    }
  | {
      phase: 'ready';
      epoch: number;
      sync: ReadySyncState;
      importStatus: Exclude<LegacyImportStatus, 'offered' | 'importing'>;
      lastSynced: CloudDataset;
      preHydrateEcho: CloudDataset | null;
    }
  | {
      phase: 'replacing';
      epoch: number;
      targetDataset: CloudDataset;
      lastSynced: CloudDataset;
      importStatus: Exclude<LegacyImportStatus, 'offered' | 'importing'>;
      preHydrateEcho: CloudDataset | null;
    }
  | {
      phase: 'replace_error';
      epoch: number;
      targetDataset: CloudDataset;
      lastSynced: CloudDataset;
      importStatus: Exclude<LegacyImportStatus, 'offered' | 'importing'>;
      preHydrateEcho: CloudDataset | null;
      error: string;
    };

export type CloudSyncEvent =
  | { type: 'RESET_LOCAL' }
  | { type: 'START_HYDRATE'; localSnapshot: CloudDataset }
  | {
      type: 'HYDRATE_SUCCEEDED';
      epoch: number;
      dataset: CloudDataset;
      isEmpty: boolean;
      hasLocalData: boolean;
      preHydrateEcho?: CloudDataset | null;
    }
  | { type: 'HYDRATE_FAILED'; epoch: number; error: string }
  | { type: 'START_RETRY_HYDRATE' }
  | { type: 'START_IMPORT' }
  | { type: 'IMPORT_SUCCEEDED'; epoch: number; applied: CloudDataset; preHydrateEcho: CloudDataset }
  | { type: 'IMPORT_FAILED'; epoch: number; error: string }
  | { type: 'DISMISS_IMPORT' }
  | {
      type: 'REALTIME_SUCCEEDED';
      epoch: number;
      applied: CloudDataset;
      preHydrateEcho: CloudDataset;
    }
  | { type: 'REALTIME_FAILED'; epoch: number; error: string }
  | { type: 'CLEAR_PRE_HYDRATE_ECHO'; epoch: number }
  | { type: 'PUSH_STARTED'; epoch: number }
  | {
      type: 'PUSH_SETTLED';
      epoch: number;
      next: CloudDataset;
      confirmedSlices: readonly CloudSyncSlice[];
      error: string | null;
    }
  | { type: 'START_REPLACE'; dataset: CloudDataset }
  | { type: 'REPLACE_SUCCEEDED'; epoch: number; dataset: CloudDataset }
  | { type: 'REPLACE_FAILED'; epoch: number; error: string };

export interface CloudSyncView {
  syncStatus: CloudSyncStatus;
  syncError: string | null;
  importStatus: LegacyImportStatus;
}

export function preferencesEqual(
  a: BackupPreferencesSnapshot,
  b: BackupPreferencesSnapshot
): boolean {
  return a.theme === b.theme && a.groupByCategory === b.groupByCategory;
}

export function datasetsEqual(a: CloudDataset, b: CloudDataset): boolean {
  return (
    a.tracker === b.tracker &&
    a.mood === b.mood &&
    a.stress === b.stress &&
    a.migraine === b.migraine &&
    a.journal === b.journal &&
    preferencesEqual(a.preferences, b.preferences)
  );
}

export function hasChangedSlices(next: CloudDataset, prev: CloudDataset): boolean {
  return !datasetsEqual(next, prev);
}

export function applyConfirmedSlices(
  prev: CloudDataset,
  next: CloudDataset,
  confirmedSlices: readonly CloudSyncSlice[]
): CloudDataset {
  if (confirmedSlices.length === 0) {
    return prev;
  }
  const confirmed: CloudDataset = { ...prev };
  for (const slice of confirmedSlices) {
    if (slice === 'tracker') confirmed.tracker = next.tracker;
    else if (slice === 'mood') confirmed.mood = next.mood;
    else if (slice === 'stress') confirmed.stress = next.stress;
    else if (slice === 'migraine') confirmed.migraine = next.migraine;
    else if (slice === 'journal') confirmed.journal = next.journal;
    else if (slice === 'preferences') confirmed.preferences = next.preferences;
  }
  return confirmed;
}

export function createInitialCloudSyncMachine(
  hasRepository: boolean,
  localSnapshot?: CloudDataset
): CloudSyncMachine {
  if (hasRepository && localSnapshot) {
    return { phase: 'hydrating', epoch: 0, localSnapshot };
  }
  return { phase: 'local', epoch: 0 };
}

export function transitionCloudSync(
  state: CloudSyncMachine,
  event: CloudSyncEvent
): CloudSyncMachine {
  switch (event.type) {
    case 'RESET_LOCAL':
      return { phase: 'local', epoch: state.epoch + 1 };

    case 'START_HYDRATE':
      return {
        phase: 'hydrating',
        epoch: state.epoch + 1,
        localSnapshot: event.localSnapshot,
      };

    case 'START_RETRY_HYDRATE':
      if (state.phase !== 'hydrate_error') return state;
      return {
        phase: 'hydrating',
        epoch: state.epoch,
        localSnapshot: state.localSnapshot,
      };

    case 'HYDRATE_SUCCEEDED':
      if (event.epoch !== state.epoch || state.phase !== 'hydrating') return state;
      if (event.isEmpty && event.hasLocalData) {
        return {
          phase: 'import_offered',
          epoch: state.epoch,
          emptyCloud: event.dataset,
          localSnapshot: state.localSnapshot,
          error: null,
        };
      }
      return {
        phase: 'ready',
        epoch: state.epoch,
        sync: { kind: 'synced', error: null },
        importStatus: 'none',
        lastSynced: event.dataset,
        preHydrateEcho: event.preHydrateEcho ?? null,
      };

    case 'HYDRATE_FAILED':
      if (event.epoch !== state.epoch || state.phase !== 'hydrating') return state;
      return {
        phase: 'hydrate_error',
        epoch: state.epoch,
        localSnapshot: state.localSnapshot,
        error: event.error,
      };

    case 'START_IMPORT':
      if (state.phase !== 'import_offered') return state;
      return {
        phase: 'importing',
        epoch: state.epoch,
        emptyCloud: state.emptyCloud,
        localSnapshot: state.localSnapshot,
      };

    case 'IMPORT_SUCCEEDED':
      if (event.epoch !== state.epoch || state.phase !== 'importing') return state;
      return {
        phase: 'ready',
        epoch: state.epoch,
        sync: { kind: 'synced', error: null },
        importStatus: 'done',
        lastSynced: event.applied,
        preHydrateEcho: event.preHydrateEcho,
      };

    case 'IMPORT_FAILED':
      if (event.epoch !== state.epoch || state.phase !== 'importing') return state;
      return {
        phase: 'import_offered',
        epoch: state.epoch,
        emptyCloud: state.emptyCloud,
        localSnapshot: state.localSnapshot,
        error: event.error,
      };

    case 'DISMISS_IMPORT':
      if (state.phase === 'import_offered') {
        return {
          phase: 'ready',
          epoch: state.epoch,
          sync: { kind: 'synced', error: null },
          importStatus: 'dismissed',
          lastSynced: state.emptyCloud,
          preHydrateEcho: null,
        };
      }
      if (state.phase === 'ready') {
        return { ...state, importStatus: 'dismissed' };
      }
      return state;

    case 'REALTIME_SUCCEEDED':
      if (event.epoch !== state.epoch || state.phase !== 'ready') return state;
      return {
        ...state,
        sync: { kind: 'synced', error: null },
        lastSynced: event.applied,
        preHydrateEcho: event.preHydrateEcho,
      };

    case 'REALTIME_FAILED':
      if (event.epoch !== state.epoch || state.phase !== 'ready') return state;
      return {
        ...state,
        sync: { kind: 'error', error: event.error },
      };

    case 'CLEAR_PRE_HYDRATE_ECHO':
      if (event.epoch !== state.epoch || state.phase !== 'ready' || state.preHydrateEcho === null) {
        return state;
      }
      return { ...state, preHydrateEcho: null };

    case 'PUSH_STARTED':
      if (event.epoch !== state.epoch || state.phase !== 'ready') return state;
      return {
        ...state,
        sync: { kind: 'syncing', error: null },
      };

    case 'PUSH_SETTLED':
      if (event.epoch !== state.epoch || state.phase !== 'ready') return state;
      return {
        ...state,
        sync:
          event.error !== null
            ? { kind: 'error', error: event.error }
            : { kind: 'synced', error: null },
        lastSynced: applyConfirmedSlices(state.lastSynced, event.next, event.confirmedSlices),
      };

    case 'START_REPLACE':
      if (state.phase === 'ready' || state.phase === 'replace_error') {
        return {
          phase: 'replacing',
          epoch: state.epoch,
          targetDataset: event.dataset,
          lastSynced: state.lastSynced,
          importStatus: state.importStatus,
          preHydrateEcho: state.preHydrateEcho,
        };
      }
      if (state.phase === 'hydrate_error') {
        return {
          phase: 'replacing',
          epoch: state.epoch,
          targetDataset: event.dataset,
          lastSynced: state.localSnapshot,
          importStatus: 'none',
          preHydrateEcho: null,
        };
      }
      if (state.phase === 'import_offered') {
        return {
          phase: 'replacing',
          epoch: state.epoch,
          targetDataset: event.dataset,
          lastSynced: state.emptyCloud,
          importStatus: 'dismissed',
          preHydrateEcho: null,
        };
      }
      return state;

    case 'REPLACE_SUCCEEDED':
      if (event.epoch !== state.epoch || state.phase !== 'replacing') return state;
      return {
        phase: 'ready',
        epoch: state.epoch,
        sync: { kind: 'synced', error: null },
        importStatus: state.importStatus,
        lastSynced: event.dataset,
        preHydrateEcho: state.preHydrateEcho,
      };

    case 'REPLACE_FAILED':
      if (event.epoch !== state.epoch || state.phase !== 'replacing') return state;
      return {
        phase: 'replace_error',
        epoch: state.epoch,
        targetDataset: state.targetDataset,
        lastSynced: state.lastSynced,
        importStatus: state.importStatus,
        preHydrateEcho: state.preHydrateEcho,
        error: event.error,
      };
  }
}

export function selectCloudSyncView(state: CloudSyncMachine): CloudSyncView {
  switch (state.phase) {
    case 'local':
      return { syncStatus: 'local', syncError: null, importStatus: 'none' };
    case 'hydrating':
      return { syncStatus: 'syncing', syncError: null, importStatus: 'none' };
    case 'hydrate_error':
      return { syncStatus: 'error', syncError: state.error, importStatus: 'none' };
    case 'import_offered':
      return {
        syncStatus: state.error !== null ? 'error' : 'synced',
        syncError: state.error,
        importStatus: 'offered',
      };
    case 'importing':
      return { syncStatus: 'syncing', syncError: null, importStatus: 'importing' };
    case 'ready':
      return {
        syncStatus: state.sync.kind,
        syncError: state.sync.error,
        importStatus: state.importStatus,
      };
    case 'replacing':
      return { syncStatus: 'syncing', syncError: null, importStatus: state.importStatus };
    case 'replace_error':
      return { syncStatus: 'error', syncError: state.error, importStatus: state.importStatus };
  }
}
