import { useEffect, useId, useState, type FormEvent } from 'react';
import {
  ALL_WEEKDAYS,
  DEFAULT_CATEGORIES,
  WEEKDAY_LABELS,
  formatDisplayDate,
  getTodayKey,
  isMigraineHabit,
  isMoodHabit,
  isSystemHabit,
  validateHabitInput,
  type DateKey,
  type Habit,
  type HabitInput,
  type Result,
} from '../domain/habits';
import { CategoryPicker } from './CategoryPicker';
import { LifecycleControls } from './LifecycleControls';
import styles from './HabitFormModal.module.css';

const FALLBACK_CATEGORIES: readonly string[] = DEFAULT_CATEGORIES;

interface HabitFormModalProps {
  /** Habit being edited; omit to create a new habit. */
  habit?: Habit;
  today?: DateKey;
  date?: DateKey;
  baseTargetOnDate?: number;
  extraSlotsOnDate?: number;
  onRemoveExtraSlot?: (count?: number) => Result;
  categories?: readonly string[];
  onAddCategory?: (name: string) => Result<string>;
  onSubmit: (input: HabitInput) => void;
  onDelete?: () => void;
  onPause?: (resumeOn?: DateKey) => Result;
  onEnd?: () => void;
  onRestart?: () => void;
  onClose: () => void;
}

export function HabitFormModal({
  habit,
  today = getTodayKey(),
  date = today,
  baseTargetOnDate,
  extraSlotsOnDate = 0,
  onRemoveExtraSlot,
  categories = FALLBACK_CATEGORIES,
  onAddCategory,
  onSubmit,
  onDelete,
  onPause,
  onEnd,
  onRestart,
  onClose,
}: HabitFormModalProps) {
  const titleId = useId();
  const nameId = `${titleId}-name`;
  const targetId = `${titleId}-target-per-day`;
  const noteId = `${titleId}-note`;
  const scheduleEveryDayId = `${titleId}-schedule-every-day`;
  const scheduleSpecificDaysId = `${titleId}-schedule-specific-days`;
  const isEdit = Boolean(habit);
  const moodHabit = Boolean(habit && isMoodHabit(habit));
  const migraineHabit = Boolean(habit && isMigraineHabit(habit));
  const systemHabit = Boolean(habit && isSystemHabit(habit));
  const [name, setName] = useState(habit?.name ?? '');
  const [target, setTarget] = useState(String(habit?.targetPerDay ?? 1));
  const [everyDay, setEveryDay] = useState(habit ? habit.weekdays.length === 7 : true);
  const [weekdays, setWeekdays] = useState<number[]>(habit?.weekdays ?? [...ALL_WEEKDAYS]);
  const [category, setCategory] = useState(habit?.category ?? '');
  const [note, setNote] = useState(habit?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const [extraError, setExtraError] = useState<string | null>(null);
  const [removedInModal, setRemovedInModal] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const effectiveBaseTarget = baseTargetOnDate ?? habit?.targetPerDay ?? 1;

  const handleRemoveExtra = (count: number) => {
    if (!onRemoveExtraSlot) return;
    const res = onRemoveExtraSlot(count);
    if (!res.ok) {
      setExtraError(res.error);
      return;
    }
    setExtraError(null);
    setRemovedInModal(true);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const toggleWeekday = (day: number) => {
    setWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedNote = note.trim();
    const input: HabitInput = {
      name: systemHabit && habit ? habit.name : name,
      targetPerDay: target.trim() === '' ? NaN : Number(target),
      weekdays: systemHabit || everyDay ? [...ALL_WEEKDAYS] : weekdays,
      ...(category ? { category } : {}),
      ...(trimmedNote ? { note: trimmedNote } : {}),
    };
    const validation = validateHabitInput(input);
    if (validation) {
      setError(validation);
      return;
    }
    onSubmit({ ...input, name: input.name.trim() });
  };

  return (
    <div className={styles.backdrop} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId} className={styles.title}>
          {isEdit ? 'Edit Habit' : 'New Habit'}
        </h2>
        <form onSubmit={handleSubmit} noValidate>
          <label className={styles.field} htmlFor={nameId}>
            <span>Name</span>
            <input
              id={nameId}
              name="habit-name"
              type="text"
              value={name}
              disabled={systemHabit}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Drink Water"
              autoFocus={!systemHabit}
            />
          </label>

          <label className={styles.field} htmlFor={targetId}>
            <span>
              {moodHabit
                ? 'Minimum moods per day'
                : migraineHabit
                  ? 'Minimum migraine check-ins per day'
                  : 'Times per day'}
            </span>
            <input
              id={targetId}
              name="target-per-day"
              type="number"
              min={1}
              step={1}
              value={target}
              autoFocus={systemHabit}
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>

          {isEdit && habit && !systemHabit && (extraSlotsOnDate > 0 || removedInModal) && (
            <section
              className={styles.extraSlots}
              aria-label={`Ad hoc extra times for ${formatDisplayDate(date)}`}
            >
              <p className={styles.extraSlotsTitle}>
                Ad hoc extra times for {formatDisplayDate(date)} (this day only)
              </p>
              {extraSlotsOnDate > 0 ? (
                <>
                  <p className={styles.extraSlotsMeta}>
                    +{extraSlotsOnDate} ad hoc extra {extraSlotsOnDate === 1 ? 'time' : 'times'} (
                    {effectiveBaseTarget + extraSlotsOnDate} total)
                  </p>
                  {onRemoveExtraSlot && (
                    <div className={styles.extraSlotsActions}>
                      <button
                        type="button"
                        className={styles.secondary}
                        onClick={() => handleRemoveExtra(1)}
                      >
                        Remove 1 extra time
                      </button>
                      {extraSlotsOnDate > 1 && (
                        <button
                          type="button"
                          className={styles.secondary}
                          onClick={() => handleRemoveExtra(extraSlotsOnDate)}
                        >
                          Remove all extra times
                        </button>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <p role="status" className={styles.extraSlotsStatus}>
                  All ad hoc extra times removed for {formatDisplayDate(date)}.
                </p>
              )}
              {extraError && (
                <p role="alert" className={styles.error}>
                  {extraError}
                </p>
              )}
            </section>
          )}

          <CategoryPicker
            value={category}
            categories={categories}
            onChange={setCategory}
            onAddCategory={onAddCategory}
          />

          <div className={styles.field}>
            <div className={styles.fieldHeader}>
              <label htmlFor={noteId}>Note (optional)</label>
              {note.trim() && (
                <button type="button" className={styles.clearLink} onClick={() => setNote('')}>
                  Clear note
                </button>
              )}
            </div>
            <textarea
              id={noteId}
              name="habit-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Take after breakfast"
            />
          </div>

          {!systemHabit && (
            <fieldset className={styles.field}>
              <legend>Schedule</legend>
              <div className={styles.scheduleToggle}>
                <label htmlFor={scheduleEveryDayId}>
                  <input
                    id={scheduleEveryDayId}
                    type="radio"
                    name="schedule"
                    value="every-day"
                    checked={everyDay}
                    onChange={() => setEveryDay(true)}
                  />
                  Every day
                </label>
                <label htmlFor={scheduleSpecificDaysId}>
                  <input
                    id={scheduleSpecificDaysId}
                    type="radio"
                    name="schedule"
                    value="specific-days"
                    checked={!everyDay}
                    onChange={() => setEveryDay(false)}
                  />
                  Specific days
                </label>
              </div>
              {!everyDay && (
                <div className={styles.pills} role="group" aria-label="Weekdays">
                  {WEEKDAY_LABELS.map((label, day) => (
                    <button
                      key={label}
                      type="button"
                      className={styles.pill}
                      aria-pressed={weekdays.includes(day)}
                      onClick={() => toggleWeekday(day)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </fieldset>
          )}

          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}

          {isEdit && habit && !systemHabit && (onPause || onEnd || onRestart) && (
            <LifecycleControls
              habit={habit}
              today={today}
              onPause={onPause}
              onEnd={onEnd}
              onRestart={onRestart}
            />
          )}

          <div className={styles.actions}>
            {isEdit && !systemHabit && onDelete && !confirmingDelete && (
              <button
                type="button"
                className={styles.dangerLink}
                onClick={() => setConfirmingDelete(true)}
              >
                Delete
              </button>
            )}
            <span className={styles.spacer} />
            <button type="button" className={styles.secondary} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.primary}>
              {isEdit ? 'Save' : 'Create Habit'}
            </button>
          </div>

          {confirmingDelete && (
            <div className={styles.confirm} role="alertdialog" aria-label="Confirm delete">
              <p>Delete “{habit?.name}” and all of its history? This cannot be undone.</p>
              <div className={styles.actions}>
                <span className={styles.spacer} />
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() => setConfirmingDelete(false)}
                >
                  Keep
                </button>
                <button type="button" className={styles.danger} onClick={onDelete}>
                  Confirm delete
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
