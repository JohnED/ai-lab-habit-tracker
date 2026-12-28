import { useMemo, useRef, useState } from 'react';
import {
  addDays,
  COMMON_INGREDIENT_TAGS,
  formatDisplayDate,
  formatLocalTime,
  getIntakesForDate,
  getMedicationClassLabel,
  getPainMedicationSafetySummary,
  getSumatriptanMgForDate,
  MEDICATION_CLASSES,
  normalizeIngredientTag,
  REBOUND_DAY_FLAG_THRESHOLD,
  REBOUND_WINDOW_DAYS,
  SUMATRIPTAN_DAILY_MAX_MG,
  type CodeineAlertSettings,
  type DateKey,
  type MedicationClass,
  type MedicationIntake,
  type MedicationIntakeInput,
  type MedicationIntakeUpdateInput,
  type MigraineState,
  type PainMedication,
  type PainMedicationInput,
  type Result,
} from '../domain/habits';
import { useDialogFocus } from '../hooks/useDialogFocus';
import styles from './PainMedicationSection.module.css';

interface PainMedicationSectionProps {
  migraineState: MigraineState;
  date: DateKey;
  today: DateKey;
  onAddMedication: (input: PainMedicationInput) => Result<PainMedication>;
  onUpdateMedication: (medicationId: string, input: PainMedicationInput) => Result<PainMedication>;
  onArchiveMedication: (medicationId: string) => void;
  onRestoreMedication: (medicationId: string) => void;
  onDeleteMedication: (medicationId: string) => void;
  onLogIntake: (input: MedicationIntakeInput) => Result<MedicationIntake>;
  onUpdateIntake: (
    intakeId: string,
    input: MedicationIntakeUpdateInput
  ) => Result<MedicationIntake>;
  onDeleteIntake: (intakeId: string) => void;
  onUpdateCodeineAlert: (patch: Partial<CodeineAlertSettings>) => Result<CodeineAlertSettings>;
}

type DayChoice = 'today' | 'yesterday' | 'selected';

export function PainMedicationSection({
  migraineState,
  date,
  today,
  onAddMedication,
  onUpdateMedication,
  onArchiveMedication,
  onRestoreMedication,
  onDeleteMedication,
  onLogIntake,
  onUpdateIntake,
  onDeleteIntake,
  onUpdateCodeineAlert,
}: PainMedicationSectionProps) {
  const activeCatalog = useMemo(
    () => migraineState.catalog.filter((m) => !m.archivedAt),
    [migraineState.catalog]
  );

  const [selectedMedId, setSelectedMedId] = useState<string>(() => activeCatalog[0]?.id ?? '');
  const effectiveMed =
    activeCatalog.find((m) => m.id === selectedMedId) ?? activeCatalog[0] ?? null;

  const isFuture = date > today;
  const isSelectedPastBeforeYesterday = date < addDays(today, -1);

  const [dayChoice, setDayChoice] = useState<DayChoice>('today');
  const [selectedDoseMg, setSelectedDoseMg] = useState<number | null>(50);
  const [strengthOverride, setStrengthOverride] = useState<string>('');
  const [tabletsTaken, setTabletsTaken] = useState<string>('1');
  const [time, setTime] = useState<string>(() => formatLocalTime());
  const [note, setNote] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Codeine snooze / plan note state
  const [snoozeDate, setSnoozeDate] = useState<string>(
    migraineState.codeineAlert.snoozedUntil ?? addDays(today, 3)
  );
  const [planNote, setPlanNote] = useState<string>(
    migraineState.codeineAlert.prescriberPlanNote ?? ''
  );
  const [codeineError, setCodeineError] = useState<string | null>(null);

  // Inline intake editing state
  const [editingIntakeId, setEditingIntakeId] = useState<string | null>(null);
  const [editTime, setEditTime] = useState<string>('12:00');
  const [editTablets, setEditTablets] = useState<string>('1');
  const [editDoseMg, setEditDoseMg] = useState<number | null>(null);
  const [editStrength, setEditStrength] = useState<string>('');
  const [editNote, setEditNote] = useState<string>('');
  const [editError, setEditError] = useState<string | null>(null);

  // Catalog manager modal
  const [catalogOpen, setCatalogOpen] = useState(false);

  const effectiveDayChoice: DayChoice =
    dayChoice === 'selected' && isSelectedPastBeforeYesterday
      ? 'selected'
      : dayChoice === 'yesterday'
        ? 'yesterday'
        : 'today';

  const resolvedDate: DateKey =
    effectiveDayChoice === 'selected'
      ? date
      : effectiveDayChoice === 'yesterday'
        ? addDays(today, -1)
        : today;

  const safety = useMemo(
    () => getPainMedicationSafetySummary(migraineState, today, date),
    [migraineState, today, date]
  );

  const selectedDayIntakes = useMemo(
    () => getIntakesForDate(migraineState, date),
    [migraineState, date]
  );
  const selectedDaySumatriptanMg = useMemo(
    () => getSumatriptanMgForDate(migraineState.intakes, date),
    [migraineState.intakes, date]
  );

  const hasSumatriptanPresets = Boolean(
    effectiveMed?.dosePresetsMg && effectiveMed.dosePresetsMg.length > 0
  );

  function handleSelectMedication(nextId: string) {
    setSelectedMedId(nextId);
    const nextMed = activeCatalog.find((m) => m.id === nextId);
    if (nextMed?.dosePresetsMg && nextMed.dosePresetsMg.length > 0) {
      setSelectedDoseMg(nextMed.dosePresetsMg[0]);
      setStrengthOverride('');
    } else {
      setSelectedDoseMg(null);
      setStrengthOverride(nextMed?.strengthLabel ?? '');
    }
    setError(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    if (!effectiveMed) {
      setError('Add or restore a medication in the catalog first.');
      return;
    }

    const parsedTablets = Number(tabletsTaken);
    const res = onLogIntake({
      medicationId: effectiveMed.id,
      date: resolvedDate,
      time,
      tabletsTaken: Number.isFinite(parsedTablets) ? parsedTablets : 0,
      ...(hasSumatriptanPresets
        ? { doseMg: selectedDoseMg }
        : strengthOverride.trim()
          ? { strengthLabel: strengthOverride.trim() }
          : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    });

    if (!res.ok) {
      setError(res.error);
      return;
    }
    setNote('');
    setTabletsTaken('1');
    setFeedback(
      `Logged ${res.value.medicationName} (${res.value.strengthLabel}) on ${resolvedDate}.`
    );
  }

  function startEditIntake(entry: MedicationIntake) {
    setEditingIntakeId(entry.id);
    setEditTime(entry.time);
    setEditTablets(String(entry.tabletsTaken));
    setEditDoseMg(entry.doseMg ?? null);
    setEditStrength(entry.strengthLabel);
    setEditNote(entry.note ?? '');
    setEditError(null);
  }

  function handleSaveIntakeEdit(entry: MedicationIntake) {
    setEditError(null);
    const parsedTablets = Number(editTablets);
    const res = onUpdateIntake(entry.id, {
      time: editTime,
      tabletsTaken: Number.isFinite(parsedTablets) ? parsedTablets : 0,
      ...(entry.doseMg !== undefined && editDoseMg !== null
        ? { doseMg: editDoseMg, strengthLabel: `${editDoseMg}mg` }
        : { strengthLabel: editStrength }),
      note: editNote,
    });
    if (!res.ok) {
      setEditError(res.error);
      return;
    }
    setEditingIntakeId(null);
  }

  function handleSaveCodeinePlan() {
    setCodeineError(null);
    const res = onUpdateCodeineAlert({ prescriberPlanNote: planNote });
    if (!res.ok) setCodeineError(res.error);
  }

  function handleSnoozeCodeine() {
    setCodeineError(null);
    const res = onUpdateCodeineAlert({ snoozedUntil: snoozeDate });
    if (!res.ok) setCodeineError(res.error);
  }

  function handleClearCodeineSnooze() {
    setCodeineError(null);
    const res = onUpdateCodeineAlert({ snoozedUntil: undefined });
    if (!res.ok) setCodeineError(res.error);
  }

  return (
    <section className={styles.section} aria-label="Pain medication tracker">
      <div className={styles.header}>
        <h2 className={styles.heading}>Pain Medications</h2>
        <div className={styles.headerMeta}>
          <span
            className={safety.reboundTenDayFlag ? styles.dangerBadge : styles.medBadge}
            data-testid="rolling-med-days-badge"
          >
            {safety.distinctMedicationDays30d} / {REBOUND_WINDOW_DAYS} medication days (aim &lt;{' '}
            {REBOUND_DAY_FLAG_THRESHOLD})
          </span>
          {selectedDaySumatriptanMg > 0 && (
            <span
              className={
                selectedDaySumatriptanMg > SUMATRIPTAN_DAILY_MAX_MG
                  ? styles.dangerBadge
                  : styles.medBadge
              }
            >
              Sumatriptan: {selectedDaySumatriptanMg}mg today
            </span>
          )}
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => setCatalogOpen(true)}
          >
            Manage catalog
          </button>
        </div>
      </div>

      {/* Non-blocking safety flags & warnings */}
      <div className={styles.alertsStack}>
        {safety.reboundTenDayFlag && (
          <div className={styles.alertFlag} role="alert" data-testid="rebound-10-day-flag">
            <strong>Rebound headache risk flag:</strong> You have logged pain medications on{' '}
            {safety.distinctMedicationDays30d} distinct days in the last {REBOUND_WINDOW_DAYS} days
            (threshold: {REBOUND_DAY_FLAG_THRESHOLD}+ days).
          </div>
        )}

        {safety.sumatriptanConsecutiveFlag && (
          <div className={styles.alertFlag} role="alert" data-testid="sumatriptan-consecutive-flag">
            <strong>Sumatriptan consecutive-day flag:</strong> Sumatriptan logged on{' '}
            {safety.sumatriptanConsecutiveDays} consecutive local calendar days.
          </div>
        )}

        {safety.sumatriptanSevenTabletWarning && (
          <div
            className={styles.alertWarning}
            role="status"
            data-testid="sumatriptan-7-tablet-warning"
          >
            <strong>Sumatriptan 30-day warning:</strong> {safety.sumatriptanTablets30d} Sumatriptan
            tablets logged in the last {REBOUND_WINDOW_DAYS} days (7+ warning; analgesics and
            codeine are counted separately).
          </div>
        )}

        {safety.codeineConsecutiveWarning && (
          <div
            className={safety.isCodeineWarningSnoozed ? styles.alertWarning : styles.alertFlag}
            role="status"
            data-testid="codeine-consecutive-warning"
          >
            <div className={styles.alertRow}>
              <span>
                <strong>Codeine check-in warning:</strong> Codeine-containing medication logged on{' '}
                {safety.codeineConsecutiveDays} consecutive local days. Consider checking in with
                your GP or pharmacist.
                {safety.isCodeineWarningSnoozed && safety.codeineSnoozedUntil
                  ? ` (Snoozed until ${safety.codeineSnoozedUntil})`
                  : ''}
              </span>
              {safety.isCodeineWarningSnoozed && (
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={handleClearCodeineSnooze}
                >
                  Clear snooze
                </button>
              )}
            </div>
            {safety.prescriberPlanNote && (
              <p className={styles.entryNote}>
                <strong>Prescriber plan:</strong> {safety.prescriberPlanNote}
              </p>
            )}
            <div className={styles.codeineControls}>
              <div className={styles.groupBlock}>
                <label className={styles.groupLabel} htmlFor="codeine-snooze-date">
                  Snooze until
                </label>
                <input
                  id="codeine-snooze-date"
                  name="codeineSnoozeDate"
                  type="date"
                  className={styles.input}
                  value={snoozeDate}
                  min={today}
                  onChange={(e) => setSnoozeDate(e.target.value)}
                />
              </div>
              <button type="button" className={styles.secondaryBtn} onClick={handleSnoozeCodeine}>
                Snooze
              </button>
              <div className={styles.groupBlock}>
                <label className={styles.groupLabel} htmlFor="codeine-plan-note">
                  Prescriber-directed plan note
                </label>
                <input
                  id="codeine-plan-note"
                  name="codeinePlanNote"
                  type="text"
                  className={`${styles.input} ${styles.noteInput}`}
                  value={planNote}
                  placeholder="Optional GP/pharmacist plan"
                  onChange={(e) => setPlanNote(e.target.value)}
                />
              </div>
              <button type="button" className={styles.secondaryBtn} onClick={handleSaveCodeinePlan}>
                Save plan
              </button>
            </div>
            {codeineError && <p className={styles.error}>{codeineError}</p>}
          </div>
        )}

        {safety.sameDayOverlaps.map((overlap) => (
          <div
            key={overlap.tag}
            className={styles.alertWarning}
            role="status"
            data-testid={`ingredient-overlap-${overlap.tag}`}
          >
            <strong>Duplicate active ingredient ({overlap.tag}):</strong>{' '}
            {overlap.medicationNames.join(' + ')} logged on {formatDisplayDate(date)}. Double-check
            total daily dose.
          </div>
        ))}

        <p className={styles.infoNote} data-testid="combination-analgesic-note">
          {safety.combinationGuidance}
        </p>
      </div>

      {/* Quick-log intake form */}
      {isFuture ? (
        <p className={styles.infoNote} data-testid="pain-medication-future-notice">
          Pain medications cannot be logged for future dates. Select today or a past date to record
          an intake.
        </p>
      ) : (
        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          <div className={styles.groupBlock}>
            <label className={styles.groupLabel} htmlFor="pain-med-select">
              Medication
            </label>
            <select
              id="pain-med-select"
              name="medicationId"
              className={styles.select}
              value={effectiveMed?.id ?? ''}
              onChange={(e) => handleSelectMedication(e.target.value)}
            >
              {activeCatalog.map((med) => (
                <option key={med.id} value={med.id}>
                  {med.name}
                </option>
              ))}
            </select>
          </div>

          {hasSumatriptanPresets && effectiveMed?.dosePresetsMg ? (
            <div className={styles.groupBlock}>
              <span className={styles.groupLabel}>Dose</span>
              <div className={styles.buttonRow} role="group" aria-label="Sumatriptan dose">
                {effectiveMed.dosePresetsMg.map((dose) => (
                  <button
                    key={dose}
                    type="button"
                    className={styles.choiceBtn}
                    aria-pressed={selectedDoseMg === dose}
                    onClick={() => setSelectedDoseMg(dose)}
                  >
                    {dose}mg
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className={styles.groupBlock}>
              <label className={styles.groupLabel} htmlFor="pain-med-strength">
                Strength label
              </label>
              <input
                id="pain-med-strength"
                name="strengthLabel"
                type="text"
                className={styles.input}
                value={strengthOverride || effectiveMed?.strengthLabel || ''}
                onChange={(e) => setStrengthOverride(e.target.value)}
              />
            </div>
          )}

          <div className={styles.groupBlock}>
            <label className={styles.groupLabel} htmlFor="pain-med-tablets">
              Tablets taken
            </label>
            <input
              id="pain-med-tablets"
              name="tabletsTaken"
              type="number"
              min={1}
              max={50}
              step={1}
              className={`${styles.input} ${styles.tabletInput}`}
              value={tabletsTaken}
              onChange={(e) => setTabletsTaken(e.target.value)}
            />
          </div>

          <div className={styles.groupBlock}>
            <span className={styles.groupLabel}>Day</span>
            <div className={styles.buttonRow} role="group" aria-label="Medication day">
              <button
                type="button"
                className={styles.choiceBtn}
                aria-pressed={effectiveDayChoice === 'today'}
                onClick={() => setDayChoice('today')}
              >
                Today
              </button>
              <button
                type="button"
                className={styles.choiceBtn}
                aria-pressed={effectiveDayChoice === 'yesterday'}
                onClick={() => setDayChoice('yesterday')}
              >
                Yesterday
              </button>
              {isSelectedPastBeforeYesterday && (
                <button
                  type="button"
                  className={styles.choiceBtn}
                  aria-pressed={effectiveDayChoice === 'selected'}
                  onClick={() => setDayChoice('selected')}
                >
                  Selected ({date})
                </button>
              )}
            </div>
          </div>

          <div className={styles.groupBlock}>
            <label className={styles.groupLabel} htmlFor="pain-med-time">
              Time
            </label>
            <input
              id="pain-med-time"
              name="medicationTime"
              type="time"
              className={styles.input}
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </div>

          <div className={styles.groupBlock}>
            <label className={styles.groupLabel} htmlFor="pain-med-note">
              Note (optional)
            </label>
            <input
              id="pain-med-note"
              name="medicationNote"
              type="text"
              className={`${styles.input} ${styles.noteInput}`}
              value={note}
              placeholder="Optional context"
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <button type="submit" className={styles.submitBtn}>
            Log medication
          </button>
        </form>
      )}

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {feedback && (
        <p className={styles.statusText} role="status">
          {feedback}
        </p>
      )}

      {/* Selected date intake list */}
      <div className={styles.listBlock}>
        <h3 className={styles.groupLabel}>Logged on {formatDisplayDate(date)}</h3>
        {selectedDayIntakes.length === 0 ? (
          <p className={styles.statusText}>No pain medications logged for this date.</p>
        ) : (
          <ul className={styles.list}>
            {selectedDayIntakes.map((entry) => {
              const isEditing = editingIntakeId === entry.id;
              return (
                <li key={entry.id} className={styles.entryItem}>
                  {isEditing ? (
                    <div className={styles.editRow}>
                      {entry.doseMg !== undefined &&
                      (entry.medicationName.toLowerCase() === 'sumatriptan' ||
                        entry.ingredientTags.includes('sumatriptan')) ? (
                        <div className={styles.buttonRow}>
                          {[50, 100].map((d) => (
                            <button
                              key={d}
                              type="button"
                              className={styles.choiceBtn}
                              aria-pressed={editDoseMg === d}
                              onClick={() => setEditDoseMg(d)}
                            >
                              {d}mg
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className={styles.groupBlock}>
                          <label className={styles.groupLabel} htmlFor={`edit-str-${entry.id}`}>
                            Strength
                          </label>
                          <input
                            id={`edit-str-${entry.id}`}
                            name={`editStrength-${entry.id}`}
                            type="text"
                            className={styles.input}
                            value={editStrength}
                            onChange={(e) => setEditStrength(e.target.value)}
                          />
                        </div>
                      )}
                      <div className={styles.groupBlock}>
                        <label className={styles.groupLabel} htmlFor={`edit-tabs-${entry.id}`}>
                          Tablets
                        </label>
                        <input
                          id={`edit-tabs-${entry.id}`}
                          name={`editTablets-${entry.id}`}
                          type="number"
                          min={1}
                          max={50}
                          className={`${styles.input} ${styles.tabletInput}`}
                          value={editTablets}
                          onChange={(e) => setEditTablets(e.target.value)}
                        />
                      </div>
                      <div className={styles.groupBlock}>
                        <label className={styles.groupLabel} htmlFor={`edit-time-${entry.id}`}>
                          Time
                        </label>
                        <input
                          id={`edit-time-${entry.id}`}
                          name={`editTime-${entry.id}`}
                          type="time"
                          className={styles.input}
                          value={editTime}
                          onChange={(e) => setEditTime(e.target.value)}
                        />
                      </div>
                      <div className={styles.groupBlock}>
                        <label className={styles.groupLabel} htmlFor={`edit-note-${entry.id}`}>
                          Note
                        </label>
                        <input
                          id={`edit-note-${entry.id}`}
                          name={`editNote-${entry.id}`}
                          type="text"
                          className={styles.input}
                          value={editNote}
                          onChange={(e) => setEditNote(e.target.value)}
                        />
                      </div>
                      <button
                        type="button"
                        className={styles.submitBtn}
                        onClick={() => handleSaveIntakeEdit(entry)}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() => setEditingIntakeId(null)}
                      >
                        Cancel
                      </button>
                      {editError && <p className={styles.error}>{editError}</p>}
                    </div>
                  ) : (
                    <>
                      <div className={styles.entryHeader}>
                        <div className={styles.entryMain}>
                          <strong>{entry.medicationName}</strong>
                          <span className={styles.medBadge}>{entry.strengthLabel}</span>
                          <span className={styles.emptyBadge}>
                            {entry.tabletsTaken} {entry.tabletsTaken === 1 ? 'tablet' : 'tablets'}
                          </span>
                          <span className={styles.entryTime}>{entry.time}</span>
                        </div>
                        <div className={styles.entryActions}>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            onClick={() => startEditIntake(entry)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className={styles.dangerBtn}
                            onClick={() => onDeleteIntake(entry.id)}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                      {entry.note && <p className={styles.entryNote}>{entry.note}</p>}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Catalog management modal */}
      {catalogOpen && (
        <CatalogManagerModal
          catalog={migraineState.catalog}
          onClose={() => setCatalogOpen(false)}
          onAddMedication={onAddMedication}
          onUpdateMedication={onUpdateMedication}
          onArchiveMedication={onArchiveMedication}
          onRestoreMedication={onRestoreMedication}
          onDeleteMedication={onDeleteMedication}
        />
      )}
    </section>
  );
}

interface CatalogManagerModalProps {
  catalog: PainMedication[];
  onClose: () => void;
  onAddMedication: (input: PainMedicationInput) => Result<PainMedication>;
  onUpdateMedication: (medicationId: string, input: PainMedicationInput) => Result<PainMedication>;
  onArchiveMedication: (medicationId: string) => void;
  onRestoreMedication: (medicationId: string) => void;
  onDeleteMedication: (medicationId: string) => void;
}

function CatalogManagerModal({
  catalog,
  onClose,
  onAddMedication,
  onUpdateMedication,
  onArchiveMedication,
  onRestoreMedication,
  onDeleteMedication,
}: CatalogManagerModalProps) {
  const [editingMedId, setEditingMedId] = useState<string | null>(null);
  const [medName, setMedName] = useState('');
  const [medClass, setMedClass] = useState<MedicationClass>('analgesic');
  const [medStrength, setMedStrength] = useState('');
  const [medFrequency, setMedFrequency] = useState('');
  const [medTags, setMedTags] = useState<string[]>([]);
  const [customTagInput, setCustomTagInput] = useState('');
  const [medError, setMedError] = useState<string | null>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  useDialogFocus(modalRef, onClose);

  function resetCatalogForm() {
    setEditingMedId(null);
    setMedName('');
    setMedClass('analgesic');
    setMedStrength('');
    setMedFrequency('');
    setMedTags([]);
    setCustomTagInput('');
    setMedError(null);
  }

  function startEditCatalogMed(med: PainMedication) {
    setEditingMedId(med.id);
    setMedName(med.name);
    setMedClass(med.medicationClass);
    setMedStrength(med.strengthLabel);
    setMedFrequency(med.defaultFrequency ?? '');
    setMedTags(med.activeIngredients.map((i) => i.tag));
    setCustomTagInput('');
    setMedError(null);
  }

  function toggleTag(tag: string) {
    setMedTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  }

  function handleSaveCatalogMed(e: React.FormEvent) {
    e.preventDefault();
    setMedError(null);
    const extraTags = customTagInput.split(',').map(normalizeIngredientTag).filter(Boolean);
    const allTags = Array.from(new Set([...medTags, ...extraTags]));
    const payload: PainMedicationInput = {
      name: medName,
      medicationClass: medClass,
      strengthLabel: medStrength,
      defaultFrequency: medFrequency,
      activeIngredients: allTags.map((tag) => ({
        tag,
        name: tag.charAt(0).toUpperCase() + tag.slice(1),
      })),
    };
    const res = editingMedId ? onUpdateMedication(editingMedId, payload) : onAddMedication(payload);
    if (!res.ok) {
      setMedError(res.error);
      return;
    }
    resetCatalogForm();
  }

  return (
    <div
      className={styles.backdrop}
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={modalRef}
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pain-med-catalog-title"
      >
        <div className={styles.modalHeader}>
          <h2 id="pain-med-catalog-title" className={styles.modalTitle}>
            Manage Pain Medication Catalog
          </h2>
          <button type="button" className={styles.secondaryBtn} onClick={onClose}>
            Close
          </button>
        </div>

        <form className={styles.form} onSubmit={handleSaveCatalogMed} noValidate>
          <div className={styles.groupBlock}>
            <label className={styles.groupLabel} htmlFor="cat-med-name">
              Name
            </label>
            <input
              id="cat-med-name"
              name="catalogMedicationName"
              type="text"
              className={styles.input}
              value={medName}
              onChange={(e) => setMedName(e.target.value)}
            />
          </div>
          <div className={styles.groupBlock}>
            <label className={styles.groupLabel} htmlFor="cat-med-class">
              Type
            </label>
            <select
              id="cat-med-class"
              name="catalogMedicationClass"
              className={styles.select}
              value={medClass}
              onChange={(e) => setMedClass(e.target.value as MedicationClass)}
            >
              {MEDICATION_CLASSES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.groupBlock}>
            <label className={styles.groupLabel} htmlFor="cat-med-strength">
              Strength label
            </label>
            <input
              id="cat-med-strength"
              name="catalogMedicationStrength"
              type="text"
              className={styles.input}
              placeholder="e.g. 500mg"
              value={medStrength}
              onChange={(e) => setMedStrength(e.target.value)}
            />
          </div>
          <div className={styles.groupBlock}>
            <label className={styles.groupLabel} htmlFor="cat-med-frequency">
              Frequency guidance (optional)
            </label>
            <input
              id="cat-med-frequency"
              name="catalogMedicationFrequency"
              type="text"
              className={styles.input}
              value={medFrequency}
              onChange={(e) => setMedFrequency(e.target.value)}
            />
          </div>
          <div className={styles.groupBlock}>
            <span className={styles.groupLabel}>Active ingredient tags</span>
            <div className={styles.buttonRow}>
              {COMMON_INGREDIENT_TAGS.map((tag) => (
                <label key={tag} className={styles.tagCheckLabel} htmlFor={`cat-tag-${tag}`}>
                  <input
                    id={`cat-tag-${tag}`}
                    name={`catalogTag-${tag}`}
                    type="checkbox"
                    checked={medTags.includes(tag)}
                    onChange={() => toggleTag(tag)}
                  />
                  {tag}
                </label>
              ))}
            </div>
          </div>
          <div className={styles.groupBlock}>
            <label className={styles.groupLabel} htmlFor="cat-custom-tags">
              Custom ingredient tags (comma-separated)
            </label>
            <input
              id="cat-custom-tags"
              name="catalogCustomTags"
              type="text"
              className={styles.input}
              placeholder="e.g. naproxen"
              value={customTagInput}
              onChange={(e) => setCustomTagInput(e.target.value)}
            />
          </div>
          <button type="submit" className={styles.submitBtn}>
            {editingMedId ? 'Update medication' : 'Add medication'}
          </button>
          {editingMedId && (
            <button type="button" className={styles.secondaryBtn} onClick={resetCatalogForm}>
              Cancel edit
            </button>
          )}
          {medError && <p className={styles.error}>{medError}</p>}
        </form>

        <ul className={styles.catalogList}>
          {catalog.map((med) => (
            <li key={med.id} className={styles.catalogItem}>
              <div className={styles.catalogInfo}>
                <strong>
                  {med.name} {med.archivedAt ? '(Archived)' : ''}
                </strong>
                <span className={styles.entryTime}>
                  {getMedicationClassLabel(med.medicationClass)} · {med.strengthLabel}
                </span>
                <div className={styles.tagRow}>
                  {med.activeIngredients.map((ing) => (
                    <span key={ing.tag} className={styles.emptyBadge}>
                      {ing.tag}
                      {ing.amountMg ? ` ${ing.amountMg}mg` : ''}
                    </span>
                  ))}
                </div>
              </div>
              <div className={styles.entryActions}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => startEditCatalogMed(med)}
                >
                  Edit
                </button>
                {med.archivedAt ? (
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => onRestoreMedication(med.id)}
                  >
                    Restore
                  </button>
                ) : (
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => onArchiveMedication(med.id)}
                  >
                    Archive
                  </button>
                )}
                <button
                  type="button"
                  className={styles.dangerBtn}
                  onClick={() => onDeleteMedication(med.id)}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
