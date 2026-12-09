import { useState, type DragEvent, type FormEvent } from 'react';
import {
  formatDisplayDate,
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
  reason: ScheduleReason;
  onToggleSlot: (slotIndex: number) => void;
  onReschedule: (targetDate: DateKey) => Result;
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
  reason,
  onToggleSlot,
  onReschedule,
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
  const [moveOpen, setMoveOpen] = useState(false);
  const [target, setTarget] = useState('');
  const [moveError, setMoveError] = useState<string | null>(null);

  const done = slots.filter(Boolean).length;
  const complete = done === slots.length;
  const targetConflict = target !== '' && target !== date && isScheduledOn(target);

  const submitMove = (e: FormEvent) => {
    e.preventDefault();
    if (targetConflict) return;
    const result = onReschedule(target);
    if (!result.ok) {
      setMoveError(result.error);
    } else {
      setMoveOpen(false);
      setTarget('');
      setMoveError(null);
    }
  };

  return (
    <li
      className={styles.row}
      data-complete={complete || undefined}
      data-dragging={isDragging || undefined}
      data-drop-target={isDropTarget || undefined}
      draggable={canReorder && !moveOpen}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
    >
      <div className={styles.header}>
        <div className={styles.titleBlock}>
          <span className={styles.name}>{habit.name}</span>
          {reason === 'bonus' && <span className={styles.bonusBadge}>Bonus</span>}
          {reason === 'moved-in' && <span className={styles.movedBadge}>Moved</span>}
        </div>
        <span className={styles.counter} aria-label={`${habit.name} progress`}>
          {done} / {slots.length}
        </span>
      </div>

      {habit.category && (
        <div className={styles.meta}>
          <span className={styles.categoryBadge}>{habit.category}</span>
        </div>
      )}

      <div className={styles.slots} role="group" aria-label={`${habit.name} slots`}>
        {slots.map((checked, idx) => (
          <button
            key={idx}
            type="button"
            role="checkbox"
            aria-checked={checked}
            aria-label={`${habit.name} ${idx + 1} of ${slots.length}`}
            className={styles.slot}
            onClick={() => onToggleSlot(idx)}
          >
            {checked ? '✓' : ''}
          </button>
        ))}
      </div>

      <div className={styles.actions}>
        {reason === 'bonus' && onRemoveBonus ? (
          <button type="button" className={styles.link} onClick={onRemoveBonus}>
            Remove bonus
          </button>
        ) : (
          <button
            type="button"
            className={styles.link}
            aria-expanded={moveOpen}
            onClick={() => {
              setMoveOpen((o) => !o);
              setMoveError(null);
            }}
          >
            Move day
          </button>
        )}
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

      {moveOpen && (
        <form className={styles.popover} onSubmit={submitMove} aria-label={`Move ${habit.name}`}>
          <label className={styles.popoverLabel}>
            Move {formatDisplayDate(date)} to
            <input
              type="date"
              value={target}
              onChange={(e) => {
                setTarget(e.target.value);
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
              disabled={!target || target === date || targetConflict}
            >
              Move
            </button>
          </div>
        </form>
      )}
    </li>
  );
}
