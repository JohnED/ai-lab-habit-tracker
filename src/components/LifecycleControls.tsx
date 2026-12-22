import { useId, useState } from 'react';
import {
  addDays,
  describeHabitStatus,
  validateResumeDate,
  type DateKey,
  type Habit,
  type Result,
} from '../domain/habits';
import styles from './HabitFormModal.module.css';

interface LifecycleControlsProps {
  habit: Habit;
  today: DateKey;
  onPause?: (resumeOn?: DateKey) => Result;
  onEnd?: () => void;
  onRestart?: () => void;
}

export function LifecycleControls({
  habit,
  today,
  onPause,
  onEnd,
  onRestart,
}: LifecycleControlsProps) {
  const lifecycleId = useId();
  const resumeOnId = `${lifecycleId}-resume-on`;
  const [resumeOn, setResumeOn] = useState('');
  const [lifecycleError, setLifecycleError] = useState<string | null>(null);

  const { status, label } = describeHabitStatus(habit, today);

  const handlePause = () => {
    if (!onPause) return;
    const validationError = validateResumeDate(today, resumeOn);
    if (validationError) {
      setLifecycleError(validationError);
      return;
    }
    const result = onPause(resumeOn || undefined);
    setLifecycleError(result.ok ? null : result.error);
  };

  return (
    <section className={styles.lifecycle} aria-label="Habit status">
      <div className={styles.lifecycleHeader}>
        <span className={styles.lifecycleTitle}>Habit status</span>
        <span className={styles.statusText}>{label}</span>
      </div>

      {status === 'active' && (
        <>
          {onPause && (
            <label className={styles.subField} htmlFor={resumeOnId}>
              <span>Resume on (optional)</span>
              <input
                id={resumeOnId}
                name="resume-on"
                type="date"
                min={addDays(today, 1)}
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
  );
}
