import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MAX_FUTURE_DAYS,
  addDays,
  getHabitBaseTargetOnDate,
  getHabitExtraTargetOnDate,
  getTodayKey,
  type DateKey,
} from './domain/habits';
import { useAuth } from './hooks/useAuth';
import { useBackupRestore } from './hooks/useBackupRestore';
import { useCloudSync } from './hooks/useCloudSync';
import { useHabitTracker } from './hooks/useHabitTracker';
import { useJournalDrafts } from './hooks/useJournalDrafts';
import { useJournalTracker } from './hooks/useJournalTracker';
import { useMigraineTracker } from './hooks/useMigraineTracker';
import { useMoodTracker } from './hooks/useMoodTracker';
import { useBooleanPreference } from './hooks/usePreference';
import { useStressTracker } from './hooks/useStressTracker';
import { useTheme } from './hooks/useTheme';
import { clearAllLocalData } from './storage/backupStorage';
import { createSupabaseRepository, type CloudDataset } from './storage/cloudRepository';
import { GROUP_BY_CATEGORY_KEY } from './storage/preferences';
import { getSupabaseClient } from './storage/supabaseClient';
import { AccountBar, AuthGate } from './components/AuthGate';
import { BackupModal } from './components/BackupModal';
import { DateNav } from './components/DateNav';
import { DayBoard } from './components/DayBoard';
import { HabitFormModal } from './components/HabitFormModal';
import { JournalSection } from './components/JournalSection';
import { MigraineSection } from './components/MigraineSection';
import { MoodSection } from './components/MoodSection';
import { StressSection } from './components/StressSection';
import { PainMedicationSection } from './components/PainMedicationSection';
import { VisualSummary } from './components/VisualSummary';
import styles from './App.module.css';

type ModalState =
  { mode: 'closed' } | { mode: 'create' } | { mode: 'edit'; habitId: string } | { mode: 'backup' };

function useToday(): DateKey {
  const [today, setToday] = useState(getTodayKey);
  useEffect(() => {
    // Pick up local midnight rollover while the tab stays open.
    const id = window.setInterval(() => setToday(getTodayKey()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return today;
}

export function App() {
  const today = useToday();
  const auth = useAuth();
  const mood = useMoodTracker();
  const stress = useStressTracker();
  const migraine = useMigraineTracker(undefined, today);
  const journal = useJournalTracker();
  const journalDrafts = useJournalDrafts();
  const tracker = useHabitTracker(undefined, today, mood.state, migraine.state);
  const { theme, toggleTheme, setThemePreference } = useTheme();
  const [grouped, toggleGrouped, setGrouped] = useBooleanPreference(GROUP_BY_CATEGORY_KEY, false);
  const [selected, setSelected] = useState<DateKey>(today);
  const [modal, setModal] = useState<ModalState>({ mode: 'closed' });
  const [backupCloudError, setBackupCloudError] = useState<string | null>(null);

  const cloudRepository = useMemo(() => {
    const client = getSupabaseClient();
    if (!client || auth.status !== 'signed-in' || !auth.user) return null;
    return createSupabaseRepository(client, auth.user.id);
  }, [auth.status, auth.user]);

  const preferencesSnapshot = useMemo(
    () => ({ theme, groupByCategory: grouped }),
    [theme, grouped]
  );

  const replaceMoodState = mood.replaceMoodState;
  const replaceStressState = stress.replaceStressState;
  const replaceMigraineState = migraine.replaceMigraineState;
  const replaceJournalState = journal.replaceJournalState;
  const replaceTrackerState = tracker.replaceTrackerState;

  const applyDataset = useCallback(
    (restored: CloudDataset): CloudDataset => {
      replaceMoodState(restored.mood);
      replaceStressState(restored.stress);
      replaceMigraineState(restored.migraine);
      replaceJournalState(restored.journal);
      const preparedTracker = replaceTrackerState(
        restored.tracker,
        restored.mood,
        restored.migraine
      );
      setThemePreference(restored.preferences.theme);
      setGrouped(restored.preferences.groupByCategory);
      return {
        ...restored,
        tracker: preparedTracker,
      };
    },
    [
      replaceMoodState,
      replaceStressState,
      replaceMigraineState,
      replaceJournalState,
      replaceTrackerState,
      setThemePreference,
      setGrouped,
    ]
  );

  const cloudSync = useCloudSync({
    repository: cloudRepository,
    trackerState: tracker.state,
    moodState: mood.state,
    stressState: stress.state,
    migraineState: migraine.state,
    journalState: journal.state,
    preferences: preferencesSnapshot,
    onHydrate: applyDataset,
  });

  const backup = useBackupRestore({
    today,
    onRestore: (restored) => {
      setBackupCloudError(null);
      const applied = applyDataset(restored);
      void cloudSync.replaceCloudDataset(applied).then((res) => {
        if (!res.ok) {
          setBackupCloudError(res.error);
        }
      });
    },
  });

  const closeModal = useCallback(() => setModal({ mode: 'closed' }), []);

  if (auth.status === 'loading' || auth.status === 'signed-out') {
    return (
      <AuthGate
        loading={auth.status === 'loading'}
        error={auth.error}
        onSignInWithGoogle={() => {
          void auth.signInWithGoogle();
        }}
      />
    );
  }

  const maxDate = addDays(today, MAX_FUTURE_DAYS);
  const date = selected > maxDate ? maxDate : selected;
  const effectiveDate = date > today ? date : today;
  const editingHabit =
    modal.mode === 'edit' ? tracker.state.habits.find((h) => h.id === modal.habitId) : undefined;

  return (
    <main className={styles.app}>
      {auth.status === 'signed-in' && (
        <AccountBar
          email={auth.user?.email ?? null}
          syncStatus={cloudSync.syncStatus}
          syncError={cloudSync.syncError}
          importStatus={cloudSync.importStatus}
          onImportLocalData={() => {
            void cloudSync.importLocalData();
          }}
          onDismissImport={cloudSync.dismissImport}
          onRetrySync={() => {
            void cloudSync.retrySync();
          }}
          onSignOut={() => {
            void auth.signOut();
          }}
          onSignOutAndClearLocal={() => {
            journalDrafts.clearAllDrafts();
            clearAllLocalData();
            void auth.signOut();
          }}
        />
      )}
      <DateNav
        date={date}
        today={today}
        maxDate={maxDate}
        shieldCount={tracker.state.shields?.count ?? 0}
        onChange={setSelected}
        onNewHabit={() => setModal({ mode: 'create' })}
        onOpenBackup={() => {
          setBackupCloudError(null);
          backup.resetFeedback();
          setModal({ mode: 'backup' });
        }}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      {journalDrafts.hasUnsavedDrafts && (
        <div className={styles.draftBanner} role="status">
          <span>
            {journalDrafts.unsavedDraftCount === 1
              ? 'Unsaved journal draft · saved locally'
              : `${journalDrafts.unsavedDraftCount} unsaved journal drafts · saved locally`}
          </span>
          <button
            type="button"
            className={styles.draftJumpBtn}
            onClick={() => {
              const heading = document.getElementById('journal-section-heading');
              heading?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
              const target = journalDrafts.drafts.newEntry
                ? document.getElementById('journal-composer-editor')
                : heading;
              target?.focus();
            }}
          >
            Jump to Journal
          </button>
        </div>
      )}

      <VisualSummary
        state={tracker.state}
        moodState={mood.state}
        migraineState={migraine.state}
        stressState={stress.state}
        date={date}
        today={today}
        onSelectDate={setSelected}
      />

      <MoodSection
        moodState={mood.state}
        date={date}
        today={today}
        nowMs={mood.nowMs}
        onLogMood={mood.logMood}
        onUpdateMoodScore={mood.updateMoodScore}
        onDeleteMoodEntry={mood.deleteMoodEntry}
        onSaveMoodNote={mood.saveMoodNote}
        onDeleteMoodNote={mood.deleteMoodNote}
      />

      <StressSection
        stressState={stress.state}
        date={date}
        today={today}
        nowMs={stress.nowMs}
        onLogStress={stress.logStress}
        onUpdateStressScore={stress.updateStressScore}
        onDeleteStressEntry={stress.deleteStressEntry}
        onSaveStressNote={stress.saveStressNote}
        onDeleteStressNote={stress.deleteStressNote}
      />

      <MigraineSection
        migraineState={migraine.state}
        date={date}
        today={today}
        onLogMigraine={migraine.logMigraine}
        onUpdateMigraine={migraine.updateMigraine}
        onResolveOngoingMigraine={migraine.resolveOngoingMigraine}
        onDeleteMigraineEntry={migraine.deleteMigraineEntry}
      />

      <PainMedicationSection
        migraineState={migraine.state}
        date={date}
        today={today}
        onAddMedication={migraine.addPainMedication}
        onUpdateMedication={migraine.updatePainMedication}
        onArchiveMedication={migraine.archivePainMedication}
        onRestoreMedication={migraine.restorePainMedication}
        onDeleteMedication={migraine.deletePainMedication}
        onLogIntake={migraine.logMedicationIntake}
        onUpdateIntake={migraine.updateMedicationIntake}
        onDeleteIntake={migraine.deleteMedicationIntake}
        onUpdateCodeineAlert={migraine.updateCodeineAlertSettings}
      />

      <DayBoard
        state={tracker.state}
        date={date}
        today={today}
        grouped={grouped}
        onToggleGrouped={toggleGrouped}
        onToggleSlot={tracker.toggleHabitSlot}
        onAddExtraSlot={tracker.addExtraSlot}
        onReschedule={tracker.rescheduleOccurrence}
        onSkip={tracker.skipOccurrence}
        onUnskip={tracker.unskipOccurrence}
        onAddBonus={tracker.addBonusOccurrence}
        onRemoveBonus={tracker.removeAddedOccurrence}
        onEdit={(habit) => setModal({ mode: 'edit', habitId: habit.id })}
        onReorder={tracker.reorderHabit}
        onRestart={(habitId) => tracker.restartHabit(habitId, today)}
      />

      <JournalSection
        journalState={journal.state}
        moodState={mood.state}
        stressState={stress.state}
        migraineState={migraine.state}
        drafts={journalDrafts.drafts}
        draftStorageError={journalDrafts.storageError}
        onAddJournalEntry={journal.addJournalEntry}
        onUpdateJournalEntry={journal.updateJournalEntry}
        onDeleteJournalEntry={journal.deleteJournalEntry}
        onSaveNewDraft={journalDrafts.saveNewDraft}
        onUpdateNewDraftTemplate={journalDrafts.updateNewDraftTemplate}
        onClearNewDraft={journalDrafts.clearNewDraft}
        onSaveEditDraft={journalDrafts.saveEditDraft}
        onClearEditDraft={journalDrafts.clearEditDraft}
      />

      {modal.mode === 'create' && (
        <HabitFormModal
          categories={tracker.state.categories}
          onAddCategory={tracker.addCategory}
          onClose={closeModal}
          onSubmit={(input) => {
            tracker.addHabit(input, effectiveDate);
            closeModal();
          }}
        />
      )}
      {modal.mode === 'edit' && editingHabit && (
        <HabitFormModal
          habit={editingHabit}
          today={today}
          date={date}
          baseTargetOnDate={getHabitBaseTargetOnDate(editingHabit, date)}
          extraSlotsOnDate={getHabitExtraTargetOnDate(
            editingHabit,
            date,
            tracker.state.extraTargets
          )}
          onRemoveExtraSlot={(count) => tracker.removeExtraSlot(editingHabit.id, date, count)}
          categories={tracker.state.categories}
          onAddCategory={tracker.addCategory}
          onClose={closeModal}
          onSubmit={(input) => {
            tracker.updateHabit(editingHabit.id, input, effectiveDate);
            closeModal();
          }}
          onPause={(resumeOn) => {
            const result = tracker.pauseHabit(editingHabit.id, today, resumeOn);
            if (result.ok) closeModal();
            return result;
          }}
          onEnd={() => {
            tracker.endHabit(editingHabit.id, today);
            closeModal();
          }}
          onRestart={() => {
            tracker.restartHabit(editingHabit.id, today);
            closeModal();
          }}
          onDelete={() => {
            tracker.deleteHabit(editingHabit.id);
            closeModal();
          }}
        />
      )}
      {modal.mode === 'backup' && (
        <BackupModal
          pendingImport={backup.pendingImport}
          errorMessage={backupCloudError ?? backup.errorMessage}
          statusMessage={backup.statusMessage}
          cloudConnected={cloudRepository !== null}
          onExport={backup.exportBackup}
          onSelectFile={backup.stageImportFile}
          onConfirmImport={backup.confirmImport}
          onCancelImport={backup.cancelImport}
          onClose={() => {
            setBackupCloudError(null);
            backup.resetFeedback();
            closeModal();
          }}
        />
      )}
    </main>
  );
}
