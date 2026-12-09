import { useMemo, useState } from 'react';
import {
  describeHabitStatus,
  entryKey,
  evaluateStreaksAndShields,
  formatDisplayDate,
  getHabitSlots,
  getHabitStatusOnDate,
  getHabitTargetOnDate,
  getScheduleReason,
  groupByCategory,
  isHabitScheduledOnDate,
  type DateKey,
  type Habit,
  type Result,
  type TrackerState,
} from '../domain/habits';
import { useDragReorder } from '../hooks/useDragReorder';
import { Drawer } from './Drawer';
import { HabitRow } from './HabitRow';
import styles from './DayBoard.module.css';

interface DayBoardProps {
  state: TrackerState;
  date: DateKey;
  today: DateKey;
  grouped: boolean;
  onToggleGrouped: () => void;
  onToggleSlot: (habitId: string, date: DateKey, slotIndex: number) => void;
  onReschedule: (habitId: string, sourceDate: DateKey, targetDate: DateKey) => Result;
  onAddBonus: (habitId: string, date: DateKey) => Result;
  onRemoveBonus: (habitId: string, date: DateKey) => void;
  onEdit: (habit: Habit) => void;
  onReorder?: (sourceHabitId: string, targetHabitId: string) => void;
  onRestart?: (habitId: string) => void;
}

export function DayBoard({
  state,
  date,
  today,
  grouped,
  onToggleGrouped,
  onToggleSlot,
  onReschedule,
  onAddBonus,
  onRemoveBonus,
  onEdit,
  onReorder,
  onRestart,
}: DayBoardProps) {
  const [bonusError, setBonusError] = useState<string | null>(null);
  const isFuture = date > today;

  const { scheduled, offSchedule, inactive } = useMemo(() => {
    const nextScheduled: Habit[] = [];
    const nextOffSchedule: Habit[] = [];
    const nextInactive: Habit[] = [];
    for (const habit of state.habits) {
      if (isHabitScheduledOnDate(habit, date, state.overrides)) {
        nextScheduled.push(habit);
      } else if (getHabitStatusOnDate(habit, date) === 'active') {
        nextOffSchedule.push(habit);
      }
      if (getHabitStatusOnDate(habit, today) !== 'active') {
        nextInactive.push(habit);
      }
    }
    return { scheduled: nextScheduled, offSchedule: nextOffSchedule, inactive: nextInactive };
  }, [state.habits, state.overrides, date, today]);

  const groups = useMemo(
    () => (grouped ? groupByCategory(scheduled, state.categories) : []),
    [grouped, scheduled, state.categories]
  );

  const streakSnapshot = useMemo(() => evaluateStreaksAndShields(state, today), [state, today]);

  const { getDragProps } = useDragReorder({
    habits: state.habits,
    grouped,
    onReorder,
  });

  if (state.habits.length === 0) {
    return (
      <section className={styles.board} aria-label="Day check-off board">
        <p className={styles.empty}>No habits yet. Create one with “+ New Habit”.</p>
      </section>
    );
  }

  const handleAddBonus = (habitId: string) => {
    const result = onAddBonus(habitId, date);
    setBonusError(result.ok ? null : result.error);
  };

  const renderHabitRow = (habit: Habit, index: number, list: Habit[]) => {
    const canReorder = Boolean(onReorder && list.length > 1);
    const prevHabit = index > 0 ? list[index - 1] : undefined;
    const nextHabit = index < list.length - 1 ? list[index + 1] : undefined;
    const dragProps = getDragProps(habit);

    return (
      <HabitRow
        key={habit.id}
        habit={habit}
        date={date}
        slots={getHabitSlots(state, habit, date)}
        target={getHabitTargetOnDate(habit, date)}
        slotsDisabled={isFuture}
        streak={streakSnapshot.streaks[habit.id] ?? 0}
        isShieldProtected={Boolean(streakSnapshot.shields.protectedDays[entryKey(habit.id, date)])}
        reason={getScheduleReason(habit, date, state.overrides)}
        onToggleSlot={(idx) => onToggleSlot(habit.id, date, idx)}
        onReschedule={(target) => onReschedule(habit.id, date, target)}
        isScheduledOn={(d) => isHabitScheduledOnDate(habit, d, state.overrides)}
        onRemoveBonus={() => onRemoveBonus(habit.id, date)}
        onEdit={() => onEdit(habit)}
        canReorder={canReorder}
        canMoveEarlier={Boolean(prevHabit)}
        canMoveLater={Boolean(nextHabit)}
        onMoveEarlier={prevHabit && onReorder ? () => onReorder(habit.id, prevHabit.id) : undefined}
        onMoveLater={nextHabit && onReorder ? () => onReorder(habit.id, nextHabit.id) : undefined}
        {...dragProps}
      />
    );
  };

  return (
    <section className={styles.board} aria-label="Day check-off board">
      {isFuture && (
        <p className={styles.futureHint} role="status">
          Planning ahead — check-offs unlock on this day.
        </p>
      )}
      {scheduled.length === 0 ? (
        <p className={styles.empty}>Nothing scheduled for this day.</p>
      ) : (
        <>
          <div className={styles.toolbar}>
            <button
              type="button"
              className={styles.groupToggle}
              aria-pressed={grouped}
              onClick={onToggleGrouped}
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

      {bonusError && (
        <p role="alert" className={styles.error}>
          {bonusError}
        </p>
      )}

      {offSchedule.length > 0 && (
        <Drawer
          title="Off-schedule habits"
          count={offSchedule.length}
          listLabel="Off-schedule habits"
        >
          {offSchedule.map((habit) => {
            const override = state.overrides[entryKey(habit.id, date)];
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
                  onClick={() => handleAddBonus(habit.id)}
                >
                  + Add for this day
                </button>
              </li>
            );
          })}
        </Drawer>
      )}

      {inactive.length > 0 && (
        <Drawer
          title="Paused & Ended habits"
          count={inactive.length}
          listLabel="Paused and ended habits"
        >
          {inactive.map((habit) => {
            const { status, label } = describeHabitStatus(habit, today);
            const isPaused = status === 'paused';
            return (
              <li key={habit.id} className={styles.offItem}>
                <span className={styles.inactiveInfo}>
                  <span>{habit.name}</span>
                  <span className={styles.statusBadge} data-status={status}>
                    {label}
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
        </Drawer>
      )}
    </section>
  );
}
