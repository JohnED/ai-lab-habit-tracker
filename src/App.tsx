import { useCallback, useEffect, useState } from 'react';
import { MAX_FUTURE_DAYS, addDays, getTodayKey, type DateKey } from './domain/habits';
import { useHabitTracker } from './hooks/useHabitTracker';
import { useMoodTracker } from './hooks/useMoodTracker';
import { useBooleanPreference } from './hooks/usePreference';
import { useTheme } from './hooks/useTheme';
import { GROUP_BY_CATEGORY_KEY } from './storage/preferences';
import { DateNav } from './components/DateNav';
import { DayBoard } from './components/DayBoard';
import { HabitFormModal } from './components/HabitFormModal';
import { MoodSection } from './components/MoodSection';
import { VisualSummary } from './components/VisualSummary';
import styles from './App.module.css';

type ModalState = { mode: 'closed' } | { mode: 'create' } | { mode: 'edit'; habitId: string };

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
  const tracker = useHabitTracker(undefined, today, mood.state);
  const { theme, toggleTheme } = useTheme();
  const [grouped, toggleGrouped] = useBooleanPreference(GROUP_BY_CATEGORY_KEY, false);
  const [selected, setSelected] = useState<DateKey>(today);
  const [modal, setModal] = useState<ModalState>({ mode: 'closed' });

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
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <VisualSummary
        state={tracker.state}
        moodState={mood.state}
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
    </main>
  );
}
