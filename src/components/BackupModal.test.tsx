import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  createEmptyJournalState,
  createEmptyMigraineState,
  createEmptyMoodState,
  createEmptyStressState,
  createEmptyTrackerState,
  ok,
} from '../domain/habits';
import type { PendingBackupImport } from '../hooks/useBackupRestore';
import { BackupModal } from './BackupModal';

const STAGED_IMPORT: PendingBackupImport = {
  fileName: 'habit-tracker-backup-2026-12-12.json',
  data: {
    schemaVersion: 2,
    sourceFormat: 'backup-v2',
    exportedAt: '2026-12-12T07:30:00.000Z',
    tracker: createEmptyTrackerState(),
    mood: createEmptyMoodState(),
    migraine: createEmptyMigraineState(),
    stress: createEmptyStressState(),
    journal: createEmptyJournalState(),
    preferences: { theme: 'dark', groupByCategory: true },
  },
  summary: {
    sourceFormat: 'backup-v2',
    exportedAt: '2026-12-12T07:30:00.000Z',
    habitCount: 4,
    customHabitCount: 2,
    completionDayCount: 5,
    moodEntryCount: 3,
    migraineEntryCount: 2,
    medicationCatalogCount: 5,
    medicationEntryCount: 1,
    stressEntryCount: 2,
    journalEntryCount: 1,
  },
};

describe('BackupModal', () => {
  it('exposes accessible file input id, name, and label and triggers export and file selection', async () => {
    const user = userEvent.setup();
    const onExport = vi.fn(() =>
      ok({
        filename: 'habit-tracker-backup-2026-12-12.json',
        json: '{}',
        payload: {
          format: 'habit-tracker-backup' as const,
          schemaVersion: 2 as const,
          exportedAt: '2026-12-12T07:30:00.000Z',
          data: {
            tracker: {
              ...createEmptyTrackerState(),
              overrides: {},
            },
            mood: createEmptyMoodState(),
            migraine: createEmptyMigraineState(),
            stress: createEmptyStressState(),
            journal: createEmptyJournalState(),
            preferences: { theme: null, groupByCategory: false },
          },
        },
      })
    );
    const onSelectFile = vi.fn(async () => ok(STAGED_IMPORT));

    render(
      <BackupModal
        pendingImport={null}
        errorMessage={null}
        statusMessage={null}
        onExport={onExport}
        onSelectFile={onSelectFile}
        onConfirmImport={vi.fn(() => ok(STAGED_IMPORT.data))}
        onCancelImport={vi.fn()}
        onClose={vi.fn()}
      />
    );

    const fileInput = screen.getByLabelText(/backup json file/i) as HTMLInputElement;
    expect(fileInput.id.trim().length).toBeGreaterThan(0);
    expect(fileInput.name).toBe('backup-file');

    await user.click(screen.getByRole('button', { name: /export json backup/i }));
    expect(onExport).toHaveBeenCalledTimes(1);

    const file = new File(['{}'], 'backup.json', { type: 'application/json' });
    await user.upload(fileInput, file);
    expect(onSelectFile).toHaveBeenCalledWith(file);
  });

  it('shows overwrite confirmation summary and handles confirm and cancel', async () => {
    const user = userEvent.setup();
    const onConfirmImport = vi.fn(() => ok(STAGED_IMPORT.data));
    const onCancelImport = vi.fn();

    render(
      <BackupModal
        pendingImport={STAGED_IMPORT}
        errorMessage={null}
        statusMessage={null}
        onExport={vi.fn()}
        onSelectFile={vi.fn()}
        onConfirmImport={onConfirmImport}
        onCancelImport={onCancelImport}
        onClose={vi.fn()}
      />
    );

    const confirmDialog = screen.getByRole('alertdialog', { name: /confirm restore backup/i });
    expect(confirmDialog).toHaveTextContent(/overwrite all existing data/i);
    expect(confirmDialog).toHaveTextContent(/Habits: 4 \(2 custom\)/);
    expect(confirmDialog).toHaveTextContent(/Logged completion days: 5/);
    expect(confirmDialog).toHaveTextContent(/Mood entries: 3/);
    expect(confirmDialog).toHaveTextContent(/Stress entries: 2/);
    expect(confirmDialog).toHaveTextContent(/Migraine entries: 2/);
    expect(confirmDialog).toHaveTextContent(/Pain medications \(catalog \/ entries\): 5 \/ 1/);

    await user.click(within(confirmDialog).getByRole('button', { name: /cancel/i }));
    expect(onCancelImport).toHaveBeenCalledTimes(1);

    await user.click(within(confirmDialog).getByRole('button', { name: /confirm restore/i }));
    expect(onConfirmImport).toHaveBeenCalledTimes(1);
  });

  it('displays error alerts, status feedback, and closes on Escape or Close button', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <BackupModal
        pendingImport={null}
        errorMessage="Invalid backup file: content is not valid JSON."
        statusMessage="Exported backup to habit-tracker-backup-2026-12-12.json."
        onExport={vi.fn()}
        onSelectFile={vi.fn()}
        onConfirmImport={vi.fn()}
        onCancelImport={vi.fn()}
        onClose={onClose}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/not valid JSON/i);
    expect(screen.getByRole('status')).toHaveTextContent(/exported backup/i);

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /^close$/i }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
