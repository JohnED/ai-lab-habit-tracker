import { useEffect, useId, useState, type FormEvent } from 'react';
import {
  ALL_WEEKDAYS,
  DEFAULT_CATEGORIES,
  formatDisplayDate,
  getInactivePeriodOnDate,
  getTodayKey,
  validateHabitInput,
  type DateKey,
  type Habit,
  type HabitInput,
} from '../domain/habits';
import styles from './HabitFormModal.module.css';

export const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const FALLBACK_CATEGORIES: readonly string[] = DEFAULT_CATEGORIES;

interface HabitFormModalProps {
  /** Habit being edited; omit to create a new habit. */
  habit?: Habit;
  today?: DateKey;
  categories?: readonly string[];
  onAddCategory?: (name: string) => { category?: string; error?: string };
  onSubmit: (input: HabitInput) => void;
  onDelete?: () => void;
  onPause?: (resumeOn?: DateKey) => string | null;
  onEnd?: () => void;
  onRestart?: () => void;
  onClose: () => void;
}

export function HabitFormModal({
  habit,
  today = getTodayKey(),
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
  const isEdit = Boolean(habit);
  const [name, setName] = useState(habit?.name ?? '');
  const [target, setTarget] = useState(String(habit?.targetPerDay ?? 1));
  const [everyDay, setEveryDay] = useState(habit ? habit.weekdays.length === 7 : true);
  const [weekdays, setWeekdays] = useState<number[]>(habit?.weekdays ?? [...ALL_WEEKDAYS]);
  const [category, setCategory] = useState(habit?.category ?? '');
  const [extraCategories, setExtraCategories] = useState<string[]>([]);
  const [newCategory, setNewCategory] = useState('');
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [resumeOn, setResumeOn] = useState('');
  const [lifecycleError, setLifecycleError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const inactivePeriod = habit ? getInactivePeriodOnDate(habit, today) : undefined;
  const status = inactivePeriod?.kind ?? 'active';

  const localCategories: string[] = [...categories];
  for (const candidate of [habit?.category, ...extraCategories]) {
    if (
      candidate &&
      !localCategories.some((c) => c.toLowerCase() === candidate.toLowerCase())
    ) {
      localCategories.push(candidate);
    }
  }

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

  const handleAddCategory = () => {
    const trimmed = newCategory.trim();
    if (!trimmed) {
      setCategoryError('Category name is required.');
      return;
    }
    setCategoryError(null);
    if (onAddCategory) {
      const result = onAddCategory(trimmed);
      if (result.error) {
        setCategoryError(result.error);
        return;
      }
      if (result.category) {
        const canonical = result.category;
        setExtraCategories((prev) =>
          prev.some((c) => c.toLowerCase() === canonical.toLowerCase()) ? prev : [...prev, canonical]
        );
        setCategory(canonical);
      }
    } else {
      const existing = localCategories.find((c) => c.toLowerCase() === trimmed.toLowerCase());
      if (existing) {
        setCategory(existing);
      } else {
        setExtraCategories((prev) => [...prev, trimmed]);
        setCategory(trimmed);
      }
    }
    setNewCategory('');
  };

  const handlePause = () => {
    if (!onPause) return;
    if (resumeOn && resumeOn <= today) {
      setLifecycleError('Resume date must be in the future.');
      return;
    }
    const err = onPause(resumeOn || undefined);
    if (err) {
      setLifecycleError(err);
    } else {
      setLifecycleError(null);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const input: HabitInput = {
      name,
      targetPerDay: target.trim() === '' ? NaN : Number(target),
      weekdays: everyDay ? [...ALL_WEEKDAYS] : weekdays,
      ...(category ? { category } : {}),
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
          <label className={styles.field}>
            <span>Name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Drink Water"
              autoFocus
            />
          </label>

          <label className={styles.field}>
            <span>Times per day</span>
            <input
              type="number"
              min={1}
              step={1}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>

          <div className={styles.field}>
            <label className={styles.subField}>
              <span>Category (optional)</span>
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">None (Uncategorized)</option>
                {localCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
            <div className={styles.newCategoryRow}>
              <input
                type="text"
                aria-label="Custom category"
                placeholder="Add custom category..."
                value={newCategory}
                onChange={(e) => {
                  setNewCategory(e.target.value);
                  setCategoryError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCategory();
                  }
                }}
              />
              <button type="button" className={styles.secondary} onClick={handleAddCategory}>
                Add category
              </button>
            </div>
            {categoryError && (
              <p role="alert" className={styles.error}>
                {categoryError}
              </p>
            )}
          </div>

          <fieldset className={styles.field}>
            <legend>Schedule</legend>
            <div className={styles.scheduleToggle}>
              <label>
                <input
                  type="radio"
                  name="schedule"
                  checked={everyDay}
                  onChange={() => setEveryDay(true)}
                />
                Every day
              </label>
              <label>
                <input
                  type="radio"
                  name="schedule"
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

          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}

          {isEdit && habit && (onPause || onEnd || onRestart) && (
            <section className={styles.lifecycle} aria-label="Habit status">
              <div className={styles.lifecycleHeader}>
                <span className={styles.lifecycleTitle}>Habit status</span>
                <span className={styles.statusText}>
                  {status === 'active'
                    ? 'Active'
                    : status === 'paused'
                      ? inactivePeriod?.endDate
                        ? `Paused until ${formatDisplayDate(inactivePeriod.endDate)}`
                        : 'Paused'
                      : 'Ended'}
                </span>
              </div>

              {status === 'active' && (
                <>
                  {onPause && (
                    <label className={styles.subField}>
                      <span>Resume on (optional)</span>
                      <input
                        type="date"
                        value={resumeOn}
                        onChange={(e) => {
                          setResumeOn(e.target.value);
                          setLifecycleError(null);
                        }}
                      />
                    </label>
                  )}
                  <div className={styles.lifecycleActions}>
                    {onPause && (
                      <button type="button" className={styles.secondary} onClick={handlePause}>
                        Pause habit
                      </button>
                    )}
                    {onEnd && (
                      <button type="button" className={styles.secondary} onClick={onEnd}>
                        End habit
                      </button>
                    )}
                  </div>
                </>
              )}

              {status === 'paused' && (
                <div className={styles.lifecycleActions}>
                  {onRestart && (
                    <button type="button" className={styles.primary} onClick={onRestart}>
                      Resume habit
                    </button>
                  )}
                  {onEnd && (
                    <button type="button" className={styles.secondary} onClick={onEnd}>
                      End habit
                    </button>
                  )}
                </div>
              )}

              {status === 'ended' && onRestart && (
                <div className={styles.lifecycleActions}>
                  <button type="button" className={styles.primary} onClick={onRestart}>
                    Restart habit
                  </button>
                </div>
              )}

              {lifecycleError && (
                <p role="alert" className={styles.error}>
                  {lifecycleError}
                </p>
              )}
            </section>
          )}

          <div className={styles.actions}>
            {isEdit && onDelete && !confirmingDelete && (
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
