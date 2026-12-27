import { useCallback, useEffect, useRef, useState } from 'react';
import {
  err,
  getTodayKey,
  ok,
  parseBackupJson,
  summarizeBackup,
  type BackupSummary,
  type DateKey,
  type HabitTrackerBackupV1,
  type NormalizedBackupData,
  type Result,
} from '../domain/habits';
import {
  applyBackupToStorage,
  buildBackupPayload,
  formatBackupFilename,
  readBackupFileText,
  serializeBackup,
  triggerBackupDownload,
} from '../storage/backupStorage';
import type { StorageLike } from '../storage/preferences';

export interface PendingBackupImport {
  fileName: string | null;
  data: NormalizedBackupData;
  summary: BackupSummary;
}

export interface ExportedBackupArtifact {
  filename: string;
  json: string;
  payload: HabitTrackerBackupV1;
}

export interface UseBackupRestoreOptions {
  storage?: StorageLike | null;
  today?: DateKey;
  onRestore: (data: NormalizedBackupData) => void;
  downloadBackup?: (filename: string, json: string) => Result;
}

export interface BackupRestoreController {
  pendingImport: PendingBackupImport | null;
  errorMessage: string | null;
  statusMessage: string | null;
  exportBackup: () => Result<ExportedBackupArtifact>;
  stageImportText: (jsonText: string, fileName?: string) => Result<PendingBackupImport>;
  stageImportFile: (file: File) => Promise<Result<PendingBackupImport>>;
  confirmImport: () => Result<NormalizedBackupData>;
  cancelImport: () => void;
  resetFeedback: () => void;
}

type BackupState =
  | { phase: 'idle' }
  | { phase: 'staged'; pending: PendingBackupImport; error?: string }
  | { phase: 'success'; message: string }
  | { phase: 'error'; message: string };

export function useBackupRestore({
  storage,
  today = getTodayKey(),
  onRestore,
  downloadBackup = triggerBackupDownload,
}: UseBackupRestoreOptions): BackupRestoreController {
  const [state, setState] = useState<BackupState>({ phase: 'idle' });

  const stateRef = useRef<BackupState>(state);
  const storageRef = useRef<StorageLike | null | undefined>(storage);
  const todayRef = useRef<DateKey>(today);
  const onRestoreRef = useRef(onRestore);
  const downloadRef = useRef(downloadBackup);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    storageRef.current = storage;
    todayRef.current = today;
    onRestoreRef.current = onRestore;
    downloadRef.current = downloadBackup;
  }, [storage, today, onRestore, downloadBackup]);

  const updateState = useCallback((next: BackupState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const exportBackup = useCallback((): Result<ExportedBackupArtifact> => {
    const payload = buildBackupPayload(storageRef.current, new Date());
    const json = serializeBackup(payload);
    const filename = formatBackupFilename(todayRef.current);
    const downloadResult = downloadRef.current(filename, json);
    if (!downloadResult.ok) {
      updateState({ phase: 'error', message: downloadResult.error });
      return err(downloadResult.error);
    }
    updateState({ phase: 'success', message: `Exported backup to ${filename}.` });
    return ok({ filename, json, payload });
  }, [updateState]);

  const stageImportText = useCallback(
    (jsonText: string, fileName?: string): Result<PendingBackupImport> => {
      const parsed = parseBackupJson(jsonText);
      if (!parsed.ok) {
        updateState({ phase: 'error', message: parsed.error });
        return err(parsed.error);
      }

      const pending: PendingBackupImport = {
        fileName: fileName?.trim() || null,
        data: parsed.value,
        summary: summarizeBackup(parsed.value),
      };
      updateState({ phase: 'staged', pending });
      return ok(pending);
    },
    [updateState]
  );

  const stageImportFile = useCallback(
    async (file: File): Promise<Result<PendingBackupImport>> => {
      const readRes = await readBackupFileText(file);
      if (!readRes.ok) {
        updateState({ phase: 'error', message: readRes.error });
        return err(readRes.error);
      }
      return stageImportText(readRes.value, file.name);
    },
    [stageImportText, updateState]
  );

  const confirmImport = useCallback((): Result<NormalizedBackupData> => {
    const current = stateRef.current;
    if (current.phase !== 'staged') {
      const message = 'No validated backup is staged for restore.';
      updateState({ phase: 'error', message });
      return err(message);
    }

    const writeRes = applyBackupToStorage(current.pending.data, storageRef.current);
    if (!writeRes.ok) {
      updateState({ phase: 'staged', pending: current.pending, error: writeRes.error });
      return err(writeRes.error);
    }

    onRestoreRef.current(writeRes.value);
    updateState({ phase: 'success', message: 'Backup restored successfully.' });
    return ok(writeRes.value);
  }, [updateState]);

  const cancelImport = useCallback(() => {
    updateState({ phase: 'idle' });
  }, [updateState]);

  const resetFeedback = useCallback(() => {
    updateState({ phase: 'idle' });
  }, [updateState]);

  const pendingImport = state.phase === 'staged' ? state.pending : null;
  const errorMessage =
    state.phase === 'error'
      ? state.message
      : state.phase === 'staged'
        ? (state.error ?? null)
        : null;
  const statusMessage = state.phase === 'success' ? state.message : null;

  return {
    pendingImport,
    errorMessage,
    statusMessage,
    exportBackup,
    stageImportText,
    stageImportFile,
    confirmImport,
    cancelImport,
    resetFeedback,
  };
}
