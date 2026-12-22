import { useId, useMemo, useState, type FormEvent } from 'react';
import {
  SUMATRIPTAN_DAILY_MAX_MG,
  SUMATRIPTAN_DOSES,
  addDays,
  formatLocalTime,
  getDailyMedicationSummary,
  getSumatriptanEntriesForDate,
  type DateKey,
  type MigraineState,
  type Result,
  type SumatriptanDayChoice,
  type SumatriptanDoseInput,
  type SumatriptanDoseMg,
  type SumatriptanDoseUpdateInput,
  type SumatriptanEntry,
} from '../domain/habits';
import styles from './SumatriptanSection.module.css';

interface SumatriptanSectionProps {
  migraineState: MigraineState;
  date: DateKey;
  onLogSumatriptan: (input: SumatriptanDoseInput) => Result<SumatriptanEntry>;
  onUpdateSumatriptan: (
    doseId: string,
    input: SumatriptanDoseUpdateInput
  ) => Result<SumatriptanEntry>;
  onDeleteSumatriptanEntry: (doseId: string) => void;
}

export function SumatriptanSection({
  migraineState,
  date,
  onLogSumatriptan,
  onUpdateSumatriptan,
  onDeleteSumatriptanEntry,
}: SumatriptanSectionProps) {
  const sectionId = useId();
  const timeId = `${sectionId}-time`;

  const [selectedDose, setSelectedDose] = useState<SumatriptanDoseMg | null>(null);
  const [dayChoice, setDayChoice] = useState<SumatriptanDayChoice>('today');
  const [customTime, setCustomTime] = useState<string>(() => formatLocalTime());
  const [error, setError] = useState<string | null>(null);

  const [editingDoseId, setEditingDoseId] = useState<string | null>(null);
  const [editDoseDraft, setEditDoseDraft] = useState<SumatriptanDoseMg>(50);
  const [editTimeDraft, setEditTimeDraft] = useState('');

  const effectiveTime = customTime;

  const entries = useMemo(
    () => getSumatriptanEntriesForDate(migraineState, date),
    [migraineState, date]
  );
  const medicationSummary = useMemo(
    () => getDailyMedicationSummary(migraineState, date),
    [migraineState, date]
  );
  const projectedTotalMg = useMemo(() => {
    if (selectedDose === null) return 0;
    const targetDate = dayChoice === 'today' ? date : addDays(date, -1);
    return getDailyMedicationSummary(migraineState, targetDate).totalMg + selectedDose;
  }, [migraineState, date, dayChoice, selectedDose]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const res = onLogSumatriptan({
      dayChoice,
      time: effectiveTime,
      doseMg: selectedDose,
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setSelectedDose(null);
    setDayChoice('today');
    setCustomTime(formatLocalTime());
    setError(null);
  };

  return (
    <section className={styles.section} aria-label="Sumatriptan medication tracker">
      <div className={styles.header}>
        <h2 className={styles.heading}>Sumatriptan Check-In</h2>
        {medicationSummary.totalMg === 0 ? (
          <span className={styles.emptyBadge} data-testid="daily-medication-summary">
            No Sumatriptan logged
          </span>
        ) : (
          <span
            className={
              medicationSummary.level === 'over-limit' ? styles.dangerBadge : styles.medBadge
            }
            data-testid="daily-medication-summary"
          >
            Sumatriptan {medicationSummary.totalMg}mg
            {medicationSummary.level === 'over-limit' ? ' (above 200mg max)' : ''}
          </span>
        )}
      </div>

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <div className={styles.groupBlock}>
          <p className={styles.groupLabel}>Sumatriptan dose</p>
          <div className={styles.buttonRow} role="group" aria-label="Sumatriptan dose">
            {SUMATRIPTAN_DOSES.map((dose) => (
              <button
                key={dose}
                type="button"
                className={styles.choiceBtn}
                aria-pressed={selectedDose === dose}
                onClick={() => {
                  setSelectedDose(dose);
                  setError(null);
                }}
              >
                {dose}mg
              </button>
            ))}
          </div>
        </div>

        <div className={styles.groupBlock}>
          <p className={styles.groupLabel}>Day taken</p>
          <div className={styles.buttonRow} role="group" aria-label="Sumatriptan day">
            {(
              [
                { value: 'today', label: 'Today' },
                { value: 'yesterday', label: 'Yesterday' },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                className={styles.choiceBtn}
                aria-pressed={dayChoice === option.value}
                onClick={() => {
                  setDayChoice(option.value);
                  setError(null);
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.groupBlock}>
          <label className={styles.groupLabel} htmlFor={timeId}>
            Time taken
          </label>
          <input
            id={timeId}
            name="sumatriptan-time"
            type="time"
            className={styles.input}
            value={effectiveTime}
            onChange={(e) => {
              setCustomTime(e.target.value);
              setError(null);
            }}
          />
        </div>

        <button type="submit" className={styles.submitBtn}>
          Log Sumatriptan
        </button>
      </form>

      {selectedDose !== null && projectedTotalMg > SUMATRIPTAN_DAILY_MAX_MG && (
        <p className={styles.error} role="status">
          Heads up: logging {selectedDose}mg would bring this day to {projectedTotalMg}mg (above the{' '}
          {SUMATRIPTAN_DAILY_MAX_MG}mg daily max).
        </p>
      )}

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      {entries.length > 0 && (
        <ul className={styles.entryList} aria-label="Sumatriptan doses for selected day">
          {entries.map((entry) => {
            const isEditing = editingDoseId === entry.id;
            const editDoseId = `${sectionId}-edit-${entry.id}-dose`;
            const editTimeId = `${sectionId}-edit-${entry.id}-time`;

            return (
              <li key={entry.id} className={styles.entryCard} data-sumatriptan-entry-id={entry.id}>
                <div className={styles.entryTop}>
                  <div className={styles.entryMeta}>
                    <span className={styles.entryTime}>{entry.time}</span>
                    <span className={styles.medBadge}>{entry.doseMg}mg</span>
                  </div>

                  <div className={styles.entryActions}>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => {
                        setEditingDoseId(entry.id);
                        setEditDoseDraft(entry.doseMg);
                        setEditTimeDraft(entry.time);
                        setError(null);
                      }}
                    >
                      Edit Sumatriptan dose
                    </button>
                    <button
                      type="button"
                      className={styles.dangerBtn}
                      onClick={() => {
                        onDeleteSumatriptanEntry(entry.id);
                        if (editingDoseId === entry.id) setEditingDoseId(null);
                      }}
                    >
                      Delete Sumatriptan dose
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <div className={styles.inlineEditor}>
                    <div className={styles.groupBlock}>
                      <label className={styles.groupLabel} htmlFor={editDoseId}>
                        Edit Sumatriptan dose
                      </label>
                      <select
                        id={editDoseId}
                        name={`sumatriptan-edit-dose-${entry.id}`}
                        className={styles.select}
                        value={editDoseDraft}
                        onChange={(e) =>
                          setEditDoseDraft(Number(e.target.value) as SumatriptanDoseMg)
                        }
                      >
                        {SUMATRIPTAN_DOSES.map((dose) => (
                          <option key={dose} value={dose}>
                            {dose}mg
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className={styles.groupBlock}>
                      <label className={styles.groupLabel} htmlFor={editTimeId}>
                        Edit Sumatriptan time
                      </label>
                      <input
                        id={editTimeId}
                        name={`sumatriptan-edit-time-${entry.id}`}
                        type="time"
                        className={styles.input}
                        value={editTimeDraft}
                        onChange={(e) => setEditTimeDraft(e.target.value)}
                      />
                    </div>

                    <button
                      type="button"
                      className={styles.submitBtn}
                      onClick={() => {
                        const res = onUpdateSumatriptan(entry.id, {
                          doseMg: editDoseDraft,
                          time: editTimeDraft,
                        });
                        if (!res.ok) {
                          setError(res.error);
                        } else {
                          setEditingDoseId(null);
                          setError(null);
                        }
                      }}
                    >
                      Save Sumatriptan dose
                    </button>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => {
                        setEditingDoseId(null);
                        setError(null);
                      }}
                    >
                      Cancel dose edit
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
