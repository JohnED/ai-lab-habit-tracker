import { useCallback, useEffect, useState } from 'react';
import { getTodayKey, type DateKey, type Habit } from './domain/habits';
import { useHabitTracker } from './hooks/useHabitTracker';
import { useTheme } from './hooks/useTheme';
import { DateNav } from './components/DateNav';
import { DayBoard } from './components/DayBoard';
import { HabitFormModal } from './components/HabitFormModal';
import { VisualSummary } from './components/VisualSummary';
import styles from './App.module.css';

type ModalState = { mode: 'closed' } | { mode: 'create' } | { mode: 'edit'; habit: Habit };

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
  const today = useToday();
  const [selected, setSelected] = useState<DateKey>(today);
  const [modal, setModal] = useState<ModalState>({ mode: 'closed' });

  const date = selected > today ? today : selected;
  const closeModal = useCallback(() => setModal({ mode: 'closed' }), []);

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
        onToggle={tracker.toggleSlot}
        onMove={tracker.moveOccurrence}
        onAddBonus={tracker.addBonus}
        onRemoveAdded={tracker.removeAdded}
        onEdit={(habit) => setModal({ mode: 'edit', habit })}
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
      {modal.mode === 'edit' && (
        <HabitFormModal
          habit={modal.habit}
          today={today}
          categories={tracker.state.categories}
          onAddCategory={tracker.addCategory}
          onClose={closeModal}
          onSubmit={(input) => {
            tracker.updateHabit(modal.habit.id, input);
            closeModal();
          }}
          onPause={(resumeOn) => {
            const error = tracker.pauseHabit(modal.habit.id, today, resumeOn);
            if (!error) closeModal();
            return error;
          }}
          onEnd={() => {
            tracker.endHabit(modal.habit.id, today);
            closeModal();
          }}
          onRestart={() => {
            tracker.restartHabit(modal.habit.id, today);
            closeModal();
          }}
          onDelete={() => {
            tracker.deleteHabit(modal.habit.id);
            closeModal();
          }}
        />
      )}
    </main>
  );
}
