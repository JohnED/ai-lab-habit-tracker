import { useId, useState, type DragEvent, type FormEvent } from 'react';
import {
  formatDisplayDate,
  isEverydayHabit,
  isMoodHabit,
  isSystemHabit,
  type DateKey,
  type Habit,
  type Result,
  type ScheduleReason,
} from '../domain/habits';
import styles from './HabitRow.module.css';

interface HabitRowProps {
  habit: Habit;
  date: DateKey;
  slots: boolean[];
  target?: number;
  slotsDisabled?: boolean;
  streak?: number;
  isShieldProtected?: boolean;
  shieldCount?: number;
  reason: ScheduleReason;
  onToggleSlot: (slotIndex: number) => void;
  onAddExtraSlot?: () => Result;
  onReschedule: (targetDate: DateKey) => Result;
  onSkip?: (useShield: boolean) => Result;
  isScheduledOn: (date: DateKey) => boolean;
  onRemoveBonus?: () => void;
  onEdit: () => void;
  canReorder?: boolean;
  canMoveEarlier?: boolean;
  canMoveLater?: boolean;
  onMoveEarlier?: () => void;
  onMoveLater?: () => void;
  isDragging?: boolean;
  isDropTarget?: boolean;
  onDragStart?: (e: DragEvent<HTMLLIElement>) => void;
  onDragOver?: (e: DragEvent<HTMLLIElement>) => void;
  onDragLeave?: () => void;
  onDrop?: (e: DragEvent<HTMLLIElement>) => void;
  onDragEnd?: () => void;
}

export function HabitRow({
  habit,
  date,
  slots,
  target = slots.length,
  slotsDisabled = false,
  streak = 0,
  isShieldProtected = false,
  shieldCount = 0,
  reason,
  onToggleSlot,
  onAddExtraSlot,
  onReschedule,
  onSkip,
  isScheduledOn,
  onRemoveBonus,
  onEdit,
  canReorder = false,
  canMoveEarlier = false,
  canMoveLater = false,
  onMoveEarlier,
  onMoveLater,
  isDragging = false,
  isDropTarget = false,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
}: HabitRowProps) {
  const rowId = useId();
  const moveDateId = `${rowId}-move-date-${habit.id}`;
  const movePopoverId = `${rowId}-move-popover`;
  const skipPopoverId = `${rowId}-skip-popover`;
  const [moveOpen, setMoveOpen] = useState(false);
  const [targetDate, setTargetDate] = useState('');
  const [moveError, setMoveError] = useState<string | null>(null);
  const [skipOpen, setSkipOpen] = useState(false);
  const [skipError, setSkipError] = useState<string | null>(null);

  const done = slots.filter(Boolean).length;
  const complete = done >= target;
  const everyday = isEverydayHabit(habit);
  const moodHabit = isMoodHabit(habit);
  const systemHabit = isSystemHabit(habit);
  const effectiveSlotsDisabled = slotsDisabled || systemHabit;
  const canUseShield = !systemHabit && shieldCount > 0 && streak > 0 && !slotsDisabled;
  const targetConflict = targetDate !== '' && targetDate !== date && isScheduledOn(targetDate);

  const submitMove = (e: FormEvent) => {
    e.preventDefault();
    if (targetConflict) return;
    const result = onReschedule(targetDate);
    if (!result.ok) {
      setMoveError(result.error);
    } else {
      setMoveOpen(false);
      setTargetDate('');
      setMoveError(null);
    }
  };

  const confirmSkip = (useShield: boolean) => {
    if (!onSkip) return;
    const result = onSkip(useShield);
    if (!result.ok) {
      setSkipError(result.error);
    } else {
      setSkipOpen(false);
      setSkipError(null);
    }
  };

  return (
    <li
      className={styles.row}
      data-complete={complete || undefined}
      data-dragging={isDragging || undefined}
      data-drop-target={isDropTarget || undefined}
      draggable={canReorder && !moveOpen && !skipOpen}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
    >
      <div className={styles.header}>
        <div className={styles.titleBlock}>
          <span className={styles.name}>{habit.name}</span>
          {streak > 0 && (
            <span
              className={styles.streakBadge}
              aria-label={`${habit.name} streak: ${streak} ${streak === 1 ? 'day' : 'days'}`}
            >
              🔥 {streak}d
            </span>
          )}
          {isShieldProtected && (
            <span className={styles.shieldedBadge} title="Protected by a Shield">
              🛡 Shielded
            </span>
          )}
          {systemHabit && (
            <span
              className={styles.autoBadge}
              title={
                moodHabit
                  ? 'Automatically completed by recorded mood check-ins'
                  : 'Automatically completed by recorded migraine check-ins'
              }
            >
              Auto-tracked
            </span>
          )}
          {reason === 'bonus' && <span className={styles.bonusBadge}>Bonus</span>}
          {reason === 'moved-in' && <span className={styles.movedBadge}>Moved</span>}
        </div>
        <span className={styles.counter} aria-label={`${habit.name} progress`}>
          {done} / {target}
        </span>
      </div>

      {habit.category && (
        <div className={styles.meta}>
          <span className={styles.categoryBadge}>{habit.category}</span>
        </div>
      )}

      {habit.note && <p className={styles.note}>{habit.note}</p>}

      <div className={styles.slots} role="group" aria-label={`${habit.name} slots`}>
        {slots.map((checked, idx) => (
          <button
            key={idx}
            type="button"
            role="checkbox"
            aria-checked={checked}
            aria-readonly={systemHabit || undefined}
            aria-label={`${habit.name} ${idx + 1} of ${slots.length}`}
            title={
              moodHabit
                ? 'Automatically completed when you log a mood'
                : systemHabit
                  ? 'Automatically completed when you log a migraine check-in'
                  : undefined
            }
            className={styles.slot}
            data-readonly={systemHabit || undefined}
            disabled={effectiveSlotsDisabled}
            onClick={() => {
              if (!effectiveSlotsDisabled) onToggleSlot(idx);
            }}
          >
            {checked ? '✓' : ''}
          </button>
        ))}
        {!systemHabit && onAddExtraSlot && (
          <button
            type="button"
            className={styles.addSlot}
            aria-label={`Add extra time for ${habit.name} on ${formatDisplayDate(date)}`}
            title="Add an extra time for this day only"
            onClick={onAddExtraSlot}
          >
            +
          </button>
        )}
      </div>

      <div className={styles.actions}>
        {systemHabit ? null : reason === 'bonus' && onRemoveBonus ? (
          <button type="button" className={styles.link} onClick={onRemoveBonus}>
            Remove bonus
          </button>
        ) : everyday && onSkip ? (
          <button
            type="button"
            className={styles.link}
            aria-expanded={skipOpen}
            aria-controls={skipPopoverId}
            onClick={() => {
              setSkipOpen((o) => !o);
              setSkipError(null);
            }}
          >
            Skip
          </button>
        ) : !everyday ? (
          <button
            type="button"
            className={styles.link}
            aria-expanded={moveOpen}
            aria-controls={movePopoverId}
            onClick={() => {
              setMoveOpen((o) => !o);
              setMoveError(null);
            }}
          >
            Move day
          </button>
        ) : null}
        <button type="button" className={styles.link} onClick={onEdit}>
          Edit
        </button>
        {canReorder && (onMoveEarlier || onMoveLater) && (
          <div className={styles.reorderControls}>
            <button
              type="button"
              className={styles.reorderButton}
              aria-label={`Move ${habit.name} earlier`}
              title="Move earlier"
              disabled={!canMoveEarlier}
              onClick={onMoveEarlier}
            >
              ←
            </button>
            <button
              type="button"
              className={styles.reorderButton}
              aria-label={`Move ${habit.name} later`}
              title="Move later"
              disabled={!canMoveLater}
              onClick={onMoveLater}
            >
              →
            </button>
          </div>
        )}
      </div>

      {skipOpen && (
        <div
          id={skipPopoverId}
          className={styles.popover}
          role="group"
          aria-label={`Skip ${habit.name}`}
        >
          <p className={styles.skipPrompt}>
            {canUseShield
              ? `Skip ${habit.name} for ${formatDisplayDate(date)}? Use 1 of ${shieldCount} ${shieldCount === 1 ? 'Shield' : 'Shields'} to keep your ${streak}d streak, or skip without a Shield (resets streak).`
              : streak > 0 && !slotsDisabled
                ? `Skip ${habit.name} for ${formatDisplayDate(date)}? No Shields available — skipping will reset your ${streak}d streak.`
                : `Skip ${habit.name} for ${formatDisplayDate(date)}?`}
          </p>
          {skipError && (
            <p role="alert" className={styles.error}>
              {skipError}
            </p>
          )}
          <div className={styles.popoverActions}>
            <button type="button" className={styles.link} onClick={() => setSkipOpen(false)}>
              Cancel
            </button>
            {canUseShield ? (
              <>
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() => confirmSkip(false)}
                >
                  Skip without Shield
                </button>
                <button type="button" className={styles.primary} onClick={() => confirmSkip(true)}>
                  Skip &amp; use Shield
                </button>
              </>
            ) : (
              <button type="button" className={styles.primary} onClick={() => confirmSkip(false)}>
                {streak > 0 && !slotsDisabled ? 'Skip without Shield' : 'Confirm skip'}
              </button>
            )}
          </div>
        </div>
      )}

      {moveOpen && (
        <form
          id={movePopoverId}
          className={styles.popover}
          onSubmit={submitMove}
          aria-label={`Move ${habit.name}`}
        >
          <label className={styles.popoverLabel} htmlFor={moveDateId}>
            Move {formatDisplayDate(date)} to
            <input
              id={moveDateId}
              name={`move-target-date-${habit.id}`}
              type="date"
              value={targetDate}
              onChange={(e) => {
                setTargetDate(e.target.value);
                setMoveError(null);
              }}
            />
          </label>
          {targetConflict && (
            <p role="alert" className={styles.error}>
              This habit is already scheduled on that date.
            </p>
          )}
          {moveError && (
            <p role="alert" className={styles.error}>
              {moveError}
            </p>
          )}
          <div className={styles.popoverActions}>
            <button type="button" className={styles.link} onClick={() => setMoveOpen(false)}>
              Cancel
            </button>
            <button
              type="submit"
              className={styles.primary}
              disabled={!targetDate || targetDate === date || targetConflict}
            >
              Move
            </button>
          </div>
        </form>
      )}
    </li>
  );
}
