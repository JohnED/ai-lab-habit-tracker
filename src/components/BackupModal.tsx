import { useId, useRef, type ChangeEvent } from 'react';
import type { NormalizedBackupData, Result } from '../domain/habits';
import type { ExportedBackupArtifact, PendingBackupImport } from '../hooks/useBackupRestore';
import { useDialogFocus } from '../hooks/useDialogFocus';
import styles from './BackupModal.module.css';

interface BackupModalProps {
  pendingImport: PendingBackupImport | null;
  errorMessage: string | null;
  statusMessage: string | null;
  cloudConnected?: boolean;
  onExport: () => Result<ExportedBackupArtifact>;
  onSelectFile: (file: File) => Promise<Result<PendingBackupImport>>;
  onConfirmImport: () => Result<NormalizedBackupData>;
  onCancelImport: () => void;
  onClose: () => void;
}

export function BackupModal({
  pendingImport,
  errorMessage,
  statusMessage,
  cloudConnected = false,
  onExport,
  onSelectFile,
  onConfirmImport,
  onCancelImport,
  onClose,
}: BackupModalProps) {
  const titleId = useId();
  const fileInputId = `${titleId}-backup-file`;
  const modalRef = useRef<HTMLDivElement | null>(null);

  useDialogFocus(modalRef, onClose);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    void onSelectFile(file);
  };

  return (
    <div className={styles.backdrop} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={modalRef}
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h2 id={titleId} className={styles.title}>
          Backup &amp; Restore
        </h2>

        <section className={styles.section} aria-label="Export JSON backup">
          <h3 className={styles.sectionTitle}>Export backup</h3>
          <p className={styles.description}>
            Download all habits, completions, schedule overrides, Shields, mood logs, stress logs,
            journal entries, migraine &amp; Sumatriptan records, and preferences as a local JSON
            file. Exported backups are unencrypted plaintext — store them securely.
          </p>
          <button type="button" className={styles.primary} onClick={onExport}>
            Export JSON Backup
          </button>
        </section>

        <section className={styles.section} aria-label="Import JSON backup">
          <h3 className={styles.sectionTitle}>Restore from backup</h3>
          <p className={styles.description}>
            Select a previously exported JSON backup file. The file is validated before anything in{' '}
            {cloudConnected ? 'your cloud account or this browser' : 'this browser'} is changed.
          </p>
          <div className={styles.field}>
            <label htmlFor={fileInputId} className={styles.fileLabel}>
              Backup JSON file
            </label>
            <input
              id={fileInputId}
              name="backup-file"
              type="file"
              accept="application/json,.json"
              className={styles.fileInput}
              onChange={handleFileChange}
            />
          </div>

          {pendingImport && (
            <div className={styles.confirm} role="alertdialog" aria-label="Confirm restore backup">
              <p className={styles.confirmWarning}>
                Restore {pendingImport.fileName ? `“${pendingImport.fileName}”` : 'this backup'}?
                This will overwrite all existing data in{' '}
                {cloudConnected ? 'your cloud account and this browser' : 'this browser'}.
              </p>
              <ul className={styles.summaryList}>
                <li>
                  Source:{' '}
                  {pendingImport.summary.exportedAt
                    ? `Exported ${pendingImport.summary.exportedAt}`
                    : 'Legacy v1 tracker snapshot'}
                </li>
                <li>
                  Habits: {pendingImport.summary.habitCount} (
                  {pendingImport.summary.customHabitCount} custom)
                </li>
                <li>Logged completion days: {pendingImport.summary.completionDayCount}</li>
                <li>Mood entries: {pendingImport.summary.moodEntryCount}</li>
                <li>Stress entries: {pendingImport.summary.stressEntryCount}</li>
                <li>Journal entries: {pendingImport.summary.journalEntryCount}</li>
                <li>Migraine entries: {pendingImport.summary.migraineEntryCount}</li>
                <li>
                  Pain medications (catalog / entries):{' '}
                  {pendingImport.summary.medicationCatalogCount} /{' '}
                  {pendingImport.summary.medicationEntryCount}
                </li>
              </ul>
              <div className={styles.actions}>
                <span className={styles.spacer} />
                <button type="button" className={styles.secondary} onClick={onCancelImport}>
                  Cancel
                </button>
                <button type="button" className={styles.danger} onClick={onConfirmImport}>
                  Confirm restore
                </button>
              </div>
            </div>
          )}
        </section>

        {errorMessage && (
          <p role="alert" className={styles.error}>
            {errorMessage}
          </p>
        )}

        {statusMessage && (
          <p role="status" className={styles.status}>
            {statusMessage}
          </p>
        )}

        <div className={styles.actions}>
          <span className={styles.spacer} />
          <button type="button" className={styles.secondary} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
