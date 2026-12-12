import { useCallback, useEffect, useState } from 'react';
import { MAX_FUTURE_DAYS, addDays, getTodayKey, type DateKey } from './domain/habits';
import { useBackupRestore } from './hooks/useBackupRestore';
import { useHabitTracker } from './hooks/useHabitTracker';
import { useMigraineTracker } from './hooks/useMigraineTracker';
import { useMoodTracker } from './hooks/useMoodTracker';
import { useBooleanPreference } from './hooks/usePreference';
import { useStressTracker } from './hooks/useStressTracker';
import { useTheme } from './hooks/useTheme';
import { GROUP_BY_CATEGORY_KEY } from './storage/preferences';
import { BackupModal } from './components/BackupModal';
import { DateNav } from './components/DateNav';
import { DayBoard } from './components/DayBoard';
import { HabitFormModal } from './components/HabitFormModal';
import { MigraineSection } from './components/MigraineSection';
import { MoodSection } from './components/MoodSection';
import { StressSection } from './components/StressSection';
import { SumatriptanSection } from './components/SumatriptanSection';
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
  const mood = useMoodTracker();
  const stress = useStressTracker();
  const migraine = useMigraineTracker(undefined, today);
  const tracker = useHabitTracker(undefined, today, mood.state, migraine.state);
  const { theme, toggleTheme, setThemePreference } = useTheme();
  const [grouped, toggleGrouped, setGrouped] = useBooleanPreference(GROUP_BY_CATEGORY_KEY, false);
  const [selected, setSelected] = useState<DateKey>(today);
  const [modal, setModal] = useState<ModalState>({ mode: 'closed' });
  const backup = useBackupRestore({
    today,
    onRestore: (restored) => {
      mood.replaceMoodState(restored.mood);
      stress.replaceStressState(restored.stress);
      migraine.replaceMigraineState(restored.migraine);
      tracker.replaceTrackerState(restored.tracker, restored.mood, restored.migraine);
      setThemePreference(restored.preferences.theme);
      setGrouped(restored.preferences.groupByCategory);
    },
  });

  const maxDate = addDays(today, MAX_FUTURE_DAYS);
  const date = selected > maxDate ? maxDate : selected;
  const effectiveDate = date > today ? date : today;
  const closeModal = useCallback(() => setModal({ mode: 'closed' }), []);
  const editingHabit =
    modal.mode === 'edit' ? tracker.state.habits.find((h) => h.id === modal.habitId) : undefined;

  return (
    <main className={styles.app}>
      <DateNav
        date={date}
        today={today}
        maxDate={maxDate}
        shieldCount={tracker.state.shields?.count ?? 0}
        onChange={setSelected}
        onNewHabit={() => setModal({ mode: 'create' })}
        onOpenBackup={() => {
          backup.resetFeedback();
          setModal({ mode: 'backup' });
        }}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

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

      <SumatriptanSection
        migraineState={migraine.state}
        date={date}
        onLogSumatriptan={migraine.logSumatriptan}
        onUpdateSumatriptan={migraine.updateSumatriptan}
        onDeleteSumatriptanEntry={migraine.deleteSumatriptanEntry}
      />

      <DayBoard
        state={tracker.state}
        date={date}
        today={today}
        grouped={grouped}
        onToggleGrouped={toggleGrouped}
        onToggleSlot={tracker.toggleHabitSlot}
        onReschedule={tracker.rescheduleOccurrence}
        onSkip={tracker.skipOccurrence}
        onUnskip={tracker.unskipOccurrence}
        onAddBonus={tracker.addBonusOccurrence}
        onRemoveBonus={tracker.removeAddedOccurrence}
        onEdit={(habit) => setModal({ mode: 'edit', habitId: habit.id })}
        onReorder={tracker.reorderHabit}
        onRestart={(habitId) => tracker.restartHabit(habitId, today)}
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
          errorMessage={backup.errorMessage}
          statusMessage={backup.statusMessage}
          onExport={backup.exportBackup}
          onSelectFile={backup.stageImportFile}
          onConfirmImport={backup.confirmImport}
          onCancelImport={backup.cancelImport}
          onClose={() => {
            backup.resetFeedback();
            closeModal();
          }}
        />
      )}
    </main>
  );
}
