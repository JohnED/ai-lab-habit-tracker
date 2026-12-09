import { useState, type DragEvent } from 'react';
import {
  formatDisplayDate,
  getHabitSlots,
  getHabitStatusOnDate,
  getInactivePeriodOnDate,
  getScheduleReason,
  isHabitScheduledOnDate,
  type DateKey,
  type Habit,
  type TrackerState,
} from '../domain/habits';
import { HabitRow } from './HabitRow';
import styles from './DayBoard.module.css';

export const GROUP_BY_CATEGORY_KEY = 'habit-tracker:group-by-category';

function loadGroupedPreference(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(GROUP_BY_CATEGORY_KEY) === 'true';
  } catch {
    return false;
  }
}

function saveGroupedPreference(grouped: boolean): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(GROUP_BY_CATEGORY_KEY, String(grouped));
    }
  } catch {
    // Keep toggle working in memory when storage is unavailable.
  }
}

interface DayBoardProps {
  state: TrackerState;
  date: DateKey;
  today?: DateKey;
  onToggle: (habitId: string, date: DateKey, slotIndex: number) => void;
  onMove: (habitId: string, sourceDate: DateKey, targetDate: DateKey) => string | null;
  onAddBonus: (habitId: string, date: DateKey) => string | null;
  onRemoveAdded: (habitId: string, date: DateKey) => void;
  onEdit: (habit: Habit) => void;
  onReorder?: (sourceHabitId: string, targetHabitId: string) => void;
  onRestart?: (habitId: string) => void;
}

interface CategoryGroup {
  key: string;
  label: string;
  habits: Habit[];
}

function groupByCategory(habits: Habit[], categoryOrder: string[]): CategoryGroup[] {
  const buckets = new Map<string, Habit[]>();
  const uncategorized: Habit[] = [];

  for (const habit of habits) {
    if (habit.category) {
      const list = buckets.get(habit.category) ?? [];
      list.push(habit);
      buckets.set(habit.category, list);
    } else {
      uncategorized.push(habit);
    }
  }

  const groups: CategoryGroup[] = [];
  for (const category of categoryOrder) {
    const list = buckets.get(category);
    if (list && list.length > 0) {
      groups.push({ key: category, label: category, habits: list });
      buckets.delete(category);
    }
  }

  // Any remaining categories not present in categoryOrder, sorted alphabetically.
  for (const category of Array.from(buckets.keys()).sort()) {
    const list = buckets.get(category)!;
    groups.push({ key: category, label: category, habits: list });
  }

  if (uncategorized.length > 0) {
    groups.push({ key: '__uncategorized__', label: 'Uncategorized', habits: uncategorized });
  }

  return groups;
}

export function DayBoard({
  state,
  date,
  today = date,
  onToggle,
  onMove,
  onAddBonus,
  onRemoveAdded,
  onEdit,
  onReorder,
  onRestart,
}: DayBoardProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [inactiveOpen, setInactiveOpen] = useState(false);
  const [grouped, setGrouped] = useState<boolean>(loadGroupedPreference);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);

  const toggleGrouped = () => {
    setGrouped((prev) => {
      const next = !prev;
      saveGroupedPreference(next);
      return next;
    });
  };

  const scheduled = state.habits.filter((h) => isHabitScheduledOnDate(h, date, state.overrides));
  const offSchedule = state.habits.filter(
    (h) => !isHabitScheduledOnDate(h, date, state.overrides) && getHabitStatusOnDate(h, date) === 'active'
  );
  const inactive = state.habits.filter((h) => getHabitStatusOnDate(h, today) !== 'active');
  const groups = grouped ? groupByCategory(scheduled, state.categories) : [];

  if (state.habits.length === 0) {
    return (
      <section className={styles.board} aria-label="Day check-off board">
        <p className={styles.empty}>No habits yet. Create one with “+ New Habit”.</p>
      </section>
    );
  }

  const canDropOn = (sourceId: string | null, target: Habit): boolean => {
    if (!onReorder || !sourceId || sourceId === target.id) return false;
    if (!grouped) return true;
    const sourceHabit = state.habits.find((h) => h.id === sourceId);
    return Boolean(sourceHabit && (sourceHabit.category ?? '') === (target.category ?? ''));
  };

  const renderHabitRow = (habit: Habit, index: number, list: Habit[]) => {
    const canReorder = Boolean(onReorder && list.length > 1);
    const prevHabit = index > 0 ? list[index - 1] : undefined;
    const nextHabit = index < list.length - 1 ? list[index + 1] : undefined;

    const handleDragStart = (e: DragEvent<HTMLLIElement>) => {
      setDraggedId(habit.id);
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', habit.id);
      }
    };

    const handleDragOver = (e: DragEvent<HTMLLIElement>) => {
      const sourceId = draggedId || e.dataTransfer?.getData('text/plain') || null;
      if (!canDropOn(sourceId, habit)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      if (dropTargetId !== habit.id) setDropTargetId(habit.id);
    };

    const handleDrop = (e: DragEvent<HTMLLIElement>) => {
      e.preventDefault();
      const sourceId = draggedId || e.dataTransfer?.getData('text/plain') || null;
      if (canDropOn(sourceId, habit) && sourceId && onReorder) {
        onReorder(sourceId, habit.id);
      }
      setDraggedId(null);
      setDropTargetId(null);
    };

    return (
      <HabitRow
        key={habit.id}
        habit={habit}
        date={date}
        slots={getHabitSlots(state, habit, date)}
        reason={getScheduleReason(habit, date, state.overrides)}
        onToggle={(idx) => onToggle(habit.id, date, idx)}
        onMove={(target) => onMove(habit.id, date, target)}
        isScheduledOn={(d) => isHabitScheduledOnDate(habit, d, state.overrides)}
        onRemoveBonus={() => onRemoveAdded(habit.id, date)}
        onEdit={() => onEdit(habit)}
        canReorder={canReorder}
        canMoveEarlier={Boolean(prevHabit)}
        canMoveLater={Boolean(nextHabit)}
        onMoveEarlier={
          prevHabit && onReorder ? () => onReorder(habit.id, prevHabit.id) : undefined
        }
        onMoveLater={nextHabit && onReorder ? () => onReorder(habit.id, nextHabit.id) : undefined}
        isDragging={draggedId === habit.id}
        isDropTarget={dropTargetId === habit.id}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragLeave={() => {
          if (dropTargetId === habit.id) setDropTargetId(null);
        }}
        onDrop={handleDrop}
        onDragEnd={() => {
          setDraggedId(null);
          setDropTargetId(null);
        }}
      />
    );
  };

  return (
    <section className={styles.board} aria-label="Day check-off board">
      {scheduled.length === 0 ? (
        <p className={styles.empty}>Nothing scheduled for this day.</p>
      ) : (
        <>
          <div className={styles.toolbar}>
            <button
              type="button"
              className={styles.groupToggle}
              aria-pressed={grouped}
              onClick={toggleGrouped}
            >
              Group by category
            </button>
          </div>
          {grouped ? (
            <div className={styles.groups}>
              {groups.map((group) => (
                <div key={group.key} className={styles.group}>
                  <h2 className={styles.groupHeading}>{group.label}</h2>
                  <ul className={styles.list} aria-label={`${group.label} scheduled habits`}>
                    {group.habits.map((h, i) => renderHabitRow(h, i, group.habits))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <ul className={styles.list} aria-label="Scheduled habits">
              {scheduled.map((h, i) => renderHabitRow(h, i, scheduled))}
            </ul>
          )}
        </>
      )}

      {offSchedule.length > 0 && (
        <div className={styles.drawer}>
          <button
            type="button"
            className={styles.drawerToggle}
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen((o) => !o)}
          >
            {drawerOpen ? '▾' : '▸'} Off-schedule habits ({offSchedule.length})
          </button>
          {drawerOpen && (
            <ul className={styles.offList} aria-label="Off-schedule habits">
              {offSchedule.map((habit) => {
                const override = state.overrides[`${habit.id}:${date}`];
                return (
                  <li key={habit.id} className={styles.offItem}>
                    <span>
                      {habit.name}
                      {override?.kind === 'skip' && override.targetDate && (
                        <span className={styles.note}>
                          {' '}
                          · moved to {formatDisplayDate(override.targetDate)}
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      className={styles.addButton}
                      aria-label={`Add ${habit.name} for this day`}
                      onClick={() => onAddBonus(habit.id, date)}
                    >
                      + Add for this day
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {inactive.length > 0 && (
        <div className={styles.drawer}>
          <button
            type="button"
            className={styles.drawerToggle}
            aria-expanded={inactiveOpen}
            onClick={() => setInactiveOpen((o) => !o)}
          >
            {inactiveOpen ? '▾' : '▸'} Paused &amp; Ended habits ({inactive.length})
          </button>
          {inactiveOpen && (
            <ul className={styles.offList} aria-label="Paused and ended habits">
              {inactive.map((habit) => {
                const period = getInactivePeriodOnDate(habit, today);
                const isPaused = period?.kind === 'paused';
                const statusLabel = isPaused
                  ? period.endDate
                    ? `Paused until ${formatDisplayDate(period.endDate)}`
                    : 'Paused'
                  : 'Ended';
                return (
                  <li key={habit.id} className={styles.offItem}>
                    <span className={styles.inactiveInfo}>
                      <span>{habit.name}</span>
                      <span className={styles.statusBadge} data-status={period?.kind}>
                        {statusLabel}
                      </span>
                    </span>
                    <div className={styles.inactiveActions}>
                      {onRestart && (
                        <button
                          type="button"
                          className={styles.restartButton}
                          aria-label={`${isPaused ? 'Resume' : 'Restart'} ${habit.name}`}
                          onClick={() => onRestart(habit.id)}
                        >
                          {isPaused ? 'Resume' : 'Restart'}
                        </button>
                      )}
                      <button
                        type="button"
                        className={styles.editLink}
                        aria-label={`Edit ${habit.name}`}
                        onClick={() => onEdit(habit)}
                      >
                        Edit
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
