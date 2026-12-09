import { useCallback, useEffect, useState } from 'react';
import { getTodayKey, type DateKey } from './domain/habits';
import { useHabitTracker } from './hooks/useHabitTracker';
import { useBooleanPreference } from './hooks/usePreference';
import { useTheme } from './hooks/useTheme';
import { GROUP_BY_CATEGORY_KEY } from './storage/preferences';
import { DateNav } from './components/DateNav';
import { DayBoard } from './components/DayBoard';
import { HabitFormModal } from './components/HabitFormModal';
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
  const tracker = useHabitTracker();
  const { theme, toggleTheme } = useTheme();
  const [grouped, toggleGrouped] = useBooleanPreference(GROUP_BY_CATEGORY_KEY, false);
  const today = useToday();
  const [selected, setSelected] = useState<DateKey>(today);
  const [modal, setModal] = useState<ModalState>({ mode: 'closed' });

  const date = selected > today ? today : selected;
  const closeModal = useCallback(() => setModal({ mode: 'closed' }), []);
  const editingHabit =
    modal.mode === 'edit' ? tracker.state.habits.find((h) => h.id === modal.habitId) : undefined;

  return (
    <main className={styles.app}>
      <DateNav
        date={date}
        today={today}
        onChange={setSelected}
        onNewHabit={() => setModal({ mode: 'create' })}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <VisualSummary
        state={tracker.state}
        date={date}
        today={today}
        onSelectDate={setSelected}
      />

      <DayBoard
        state={tracker.state}
        date={date}
        today={today}
        grouped={grouped}
        onToggleGrouped={toggleGrouped}
        onToggleSlot={tracker.toggleHabitSlot}
        onReschedule={tracker.rescheduleOccurrence}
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
            tracker.addHabit(input, today);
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
            tracker.updateHabit(editingHabit.id, input);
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
