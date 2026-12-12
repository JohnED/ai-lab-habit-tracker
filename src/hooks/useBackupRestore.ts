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

export function useBackupRestore({
  storage,
  today = getTodayKey(),
  onRestore,
  downloadBackup = triggerBackupDownload,
}: UseBackupRestoreOptions): BackupRestoreController {
  const [pendingImport, setPendingImport] = useState<PendingBackupImport | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const pendingRef = useRef<PendingBackupImport | null>(pendingImport);
  const storageRef = useRef<StorageLike | null | undefined>(storage);
  const todayRef = useRef<DateKey>(today);
  const onRestoreRef = useRef(onRestore);
  const downloadRef = useRef(downloadBackup);

  useEffect(() => {
    pendingRef.current = pendingImport;
  }, [pendingImport]);

  useEffect(() => {
    storageRef.current = storage;
    todayRef.current = today;
    onRestoreRef.current = onRestore;
    downloadRef.current = downloadBackup;
  }, [storage, today, onRestore, downloadBackup]);

  const exportBackup = useCallback((): Result<ExportedBackupArtifact> => {
    const payload = buildBackupPayload(storageRef.current, new Date());
    const json = serializeBackup(payload);
    const filename = formatBackupFilename(todayRef.current);
    const downloadResult = downloadRef.current(filename, json);
    if (!downloadResult.ok) {
      setErrorMessage(downloadResult.error);
      setStatusMessage(null);
      return err(downloadResult.error);
    }
    setErrorMessage(null);
    setStatusMessage(`Exported backup to ${filename}.`);
    return ok({ filename, json, payload });
  }, []);

  const stageImportText = useCallback(
    (jsonText: string, fileName?: string): Result<PendingBackupImport> => {
      const parsed = parseBackupJson(jsonText);
      if (!parsed.ok) {
        pendingRef.current = null;
        setPendingImport(null);
        setStatusMessage(null);
        setErrorMessage(parsed.error);
        return err(parsed.error);
      }

      const staged: PendingBackupImport = {
        fileName: fileName?.trim() || null,
        data: parsed.value,
        summary: summarizeBackup(parsed.value),
      };
      pendingRef.current = staged;
      setPendingImport(staged);
      setErrorMessage(null);
      setStatusMessage(null);
      return ok(staged);
    },
    []
  );

  const stageImportFile = useCallback(
    async (file: File): Promise<Result<PendingBackupImport>> => {
      const readRes = await readBackupFileText(file);
      if (!readRes.ok) {
        pendingRef.current = null;
        setPendingImport(null);
        setStatusMessage(null);
        setErrorMessage(readRes.error);
        return err(readRes.error);
      }
      return stageImportText(readRes.value, file.name);
    },
    [stageImportText]
  );

  const confirmImport = useCallback((): Result<NormalizedBackupData> => {
    const current = pendingRef.current;
    if (!current) {
      const message = 'No validated backup is staged for restore.';
      setErrorMessage(message);
      return err(message);
    }

    const writeRes = applyBackupToStorage(current.data, storageRef.current);
    if (!writeRes.ok) {
      setErrorMessage(writeRes.error);
      setStatusMessage(null);
      return err(writeRes.error);
    }

    onRestoreRef.current(writeRes.value);
    pendingRef.current = null;
    setPendingImport(null);
    setErrorMessage(null);
    setStatusMessage('Backup restored successfully.');
    return ok(writeRes.value);
  }, []);

  const cancelImport = useCallback(() => {
    pendingRef.current = null;
    setPendingImport(null);
    setErrorMessage(null);
  }, []);

  const resetFeedback = useCallback(() => {
    pendingRef.current = null;
    setPendingImport(null);
    setErrorMessage(null);
    setStatusMessage(null);
  }, []);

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
