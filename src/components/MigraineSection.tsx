import { useId, useMemo, useState, type FormEvent } from 'react';
import {
  PAIN_SCALE,
  formatDisplayDate,
  formatEpisodeDuration,
  formatLocalTime,
  getDailyMigraineSummary,
  getMigraineEntriesForDate,
  getOpenOngoingMigrainesBeforeDate,
  isMigraineEntryOngoing,
  type DateKey,
  type MigraineEntry,
  type MigraineEntryInput,
  type MigraineState,
  type MigraineStatus,
  type PainScore,
  type Result,
} from '../domain/habits';
import styles from './MigraineSection.module.css';

interface MigraineSectionProps {
  migraineState: MigraineState;
  date: DateKey;
  today: DateKey;
  onLogMigraine: (input: MigraineEntryInput) => Result<MigraineEntry>;
  onUpdateMigraine: (entryId: string, input: MigraineEntryInput) => Result<MigraineEntry>;
  onResolveOngoingMigraine: (
    entryId: string,
    endDate: DateKey,
    endTime: string,
    endNote?: string
  ) => Result<MigraineEntry>;
  onDeleteMigraineEntry: (entryId: string) => void;
}

interface EditDraft {
  status: MigraineStatus;
  painScore: PainScore | null;
  startTime: string;
  endTime: string;
  endDate: DateKey;
  note: string;
  endNote: string;
}

function formatEntryTimeframe(entry: MigraineEntry): string | null {
  if (entry.status === 'no' || !entry.startTime) return null;
  if (isMigraineEntryOngoing(entry)) {
    return `Started ${entry.startTime} · Ongoing`;
  }
  const duration = formatEpisodeDuration(entry);
  const endPart =
    entry.endDate && entry.endDate !== entry.date
      ? `${formatDisplayDate(entry.endDate)} ${entry.endTime}`
      : entry.endTime;
  return `${entry.startTime} – ${endPart}${duration ? ` (${duration})` : ''}`;
}

export function MigraineSection({
  migraineState,
  date,
  today,
  onLogMigraine,
  onUpdateMigraine,
  onResolveOngoingMigraine,
  onDeleteMigraineEntry,
}: MigraineSectionProps) {
  const sectionId = useId();
  const startTimeId = `${sectionId}-start-time`;
  const endTimeId = `${sectionId}-end-time`;
  const endDateId = `${sectionId}-end-date`;
  const noteId = `${sectionId}-note`;
  const endNoteId = `${sectionId}-end-note`;
  const promptEndTimeId = `${sectionId}-prompt-end-time`;
  const promptEndDateId = `${sectionId}-prompt-end-date`;
  const promptEndNoteId = `${sectionId}-prompt-end-note`;

  const [selectedStatus, setSelectedStatus] = useState<MigraineStatus | null>(null);
  const [selectedPain, setSelectedPain] = useState<PainScore | null>(null);
  const [draftStartTime, setDraftStartTime] = useState('');
  const [draftEndTime, setDraftEndTime] = useState('');
  const [draftEndDateState, setDraftEndDateState] = useState<{
    forDate: DateKey;
    value: DateKey;
  } | null>(null);
  const [draftNote, setDraftNote] = useState('');
  const [draftEndNote, setDraftEndNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [dismissedOngoing, setDismissedOngoing] = useState<Record<string, true>>({});
  const [promptDraft, setPromptDraft] = useState<{
    entryId: string;
    endDate: DateKey;
    endTime: string;
    endNote: string;
  } | null>(null);
  const [promptError, setPromptError] = useState<string | null>(null);

  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);

  const isFuture = date > today;
  const effectiveEndDate = draftEndDateState?.forDate === date ? draftEndDateState.value : date;

  const entries = useMemo(
    () => getMigraineEntriesForDate(migraineState, date),
    [migraineState, date]
  );
  const latestInlineNote = useMemo<{ entryId: string; kind: 'onset' | 'end' } | null>(() => {
    let winner: { entryId: string; kind: 'onset' | 'end'; key: string; fallbackMs: number } | null =
      null;
    const consider = (
      entryId: string,
      kind: 'onset' | 'end',
      datePart: string,
      timePart: string | undefined,
      fallbackIso: string
    ) => {
      const parsedMs = Date.parse(fallbackIso);
      const fallbackMs = Number.isNaN(parsedMs) ? 0 : parsedMs;
      const key = timePart ? `${datePart}T${timePart}` : '';
      if (!winner) {
        winner = { entryId, kind, key, fallbackMs };
        return;
      }
      if (key && winner.key) {
        if (
          key > winner.key ||
          (key === winner.key && (kind === 'end' || fallbackMs >= winner.fallbackMs))
        ) {
          winner = { entryId, kind, key, fallbackMs };
        }
      } else if (fallbackMs >= winner.fallbackMs) {
        winner = { entryId, kind, key, fallbackMs };
      }
    };

    for (const item of entries) {
      if (item.note?.trim()) {
        consider(item.id, 'onset', item.date, item.startTime, item.createdAt);
      }
      if (item.endNote?.trim()) {
        consider(
          item.id,
          'end',
          item.endDate ?? item.date,
          item.endTime,
          item.updatedAt || item.createdAt
        );
      }
    }
    const resolved = winner as { entryId: string; kind: 'onset' | 'end' } | null;
    return resolved ? { entryId: resolved.entryId, kind: resolved.kind } : null;
  }, [entries]);
  const migraineSummary = useMemo(
    () => getDailyMigraineSummary(migraineState, date, today),
    [migraineState, date, today]
  );

  const openPriorOngoing = useMemo(
    () => getOpenOngoingMigrainesBeforeDate(migraineState, today),
    [migraineState, today]
  );
  const promptEntry = useMemo(
    () => openPriorOngoing.find((entry) => !dismissedOngoing[`${entry.id}:${today}`]) ?? null,
    [openPriorOngoing, dismissedOngoing, today]
  );

  const activePromptEndDate =
    promptEntry && promptDraft?.entryId === promptEntry.id ? promptDraft.endDate : today;
  const activePromptEndTime =
    promptEntry && promptDraft?.entryId === promptEntry.id
      ? promptDraft.endTime
      : formatLocalTime();
  const activePromptEndNote =
    promptEntry && promptDraft?.entryId === promptEntry.id ? promptDraft.endNote : '';

  const handleSelectStatus = (nextStatus: MigraineStatus) => {
    setSelectedStatus(nextStatus);
    setError(null);
    if (nextStatus !== 'yes') {
      setSelectedPain(null);
    }
    if (nextStatus === 'no') {
      setDraftEndTime('');
      setDraftEndNote('');
    } else if (!draftStartTime) {
      setDraftStartTime(date === today ? formatLocalTime() : '09:00');
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isFuture) return;
    if (selectedStatus === null) {
      setError('Select No, Cusp, or Yes for head/eyestrain status.');
      return;
    }

    const hasEndTime = selectedStatus !== 'no' && draftEndTime.trim() !== '';
    const res = onLogMigraine({
      date,
      status: selectedStatus,
      painScore: selectedStatus === 'yes' ? selectedPain : undefined,
      startTime: selectedStatus === 'no' ? undefined : draftStartTime,
      endDate: hasEndTime ? effectiveEndDate : undefined,
      endTime: selectedStatus === 'no' ? undefined : draftEndTime,
      note: draftNote,
      endNote: hasEndTime ? draftEndNote : undefined,
    });

    if (!res.ok) {
      setError(res.error);
      return;
    }

    setSelectedStatus(null);
    setSelectedPain(null);
    setDraftStartTime('');
    setDraftEndTime('');
    setDraftEndDateState(null);
    setDraftNote('');
    setDraftEndNote('');
    setError(null);
  };

  const handleResolvePrompt = (e: FormEvent) => {
    e.preventDefault();
    if (!promptEntry) return;
    const res = onResolveOngoingMigraine(
      promptEntry.id,
      activePromptEndDate,
      activePromptEndTime,
      activePromptEndNote
    );
    if (!res.ok) {
      setPromptError(res.error);
      return;
    }
    setPromptDraft(null);
    setPromptError(null);
  };

  const openEditForEntry = (entry: MigraineEntry) => {
    setEditingEntryId(entry.id);
    setEditDraft({
      status: entry.status,
      painScore: entry.painScore ?? null,
      startTime: entry.startTime ?? (entry.date === today ? formatLocalTime() : '09:00'),
      endTime: entry.endTime ?? '',
      endDate: entry.endDate ?? entry.date,
      note: entry.note ?? '',
      endNote: entry.endNote ?? '',
    });
    setError(null);
  };

  return (
    <section className={styles.section} aria-label="Migraine tracker">
      <div className={styles.header}>
        <h2 className={styles.heading}>Migraine Check-In</h2>
        <div className={styles.headerBadges}>
          {migraineSummary.level === 'empty' ? (
            <span className={styles.emptyBadge} data-testid="daily-migraine-summary">
              No migraine check-ins
            </span>
          ) : migraineSummary.level === 'clear' ? (
            <span className={styles.clearBadge} data-testid="daily-migraine-summary">
              Clear (No migraine)
            </span>
          ) : migraineSummary.level === 'cusp' ? (
            <span className={styles.cuspBadge} data-testid="daily-migraine-summary">
              Cusp{migraineSummary.hasOngoing ? ' · Ongoing' : ''}
            </span>
          ) : (
            <span className={styles.dangerBadge} data-testid="daily-migraine-summary">
              Migraine · Peak {migraineSummary.peakPain} / 10
              {migraineSummary.hasOngoing ? ' · Ongoing' : ''}
            </span>
          )}
        </div>
      </div>

      {promptEntry && (
        <form
          className={styles.ongoingPrompt}
          role="region"
          aria-label="Ongoing migraine follow-up"
          data-testid="ongoing-migraine-prompt"
          onSubmit={handleResolvePrompt}
        >
          <p className={styles.ongoingPromptTitle}>
            Ongoing{' '}
            {promptEntry.status === 'cusp' ? 'cusp' : `migraine (pain ${promptEntry.painScore}/10)`}{' '}
            started {formatDisplayDate(promptEntry.date)}
            {promptEntry.startTime ? ` at ${promptEntry.startTime}` : ''} — when did it end?
          </p>

          <div className={styles.ongoingPromptRow}>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor={promptEndTimeId}>
                Ongoing end time
              </label>
              <input
                id={promptEndTimeId}
                name="ongoing-migraine-end-time"
                type="time"
                className={styles.input}
                value={activePromptEndTime}
                onChange={(e) => {
                  setPromptDraft({
                    entryId: promptEntry.id,
                    endDate: activePromptEndDate,
                    endTime: e.target.value,
                    endNote: activePromptEndNote,
                  });
                  setPromptError(null);
                }}
              />
            </div>

            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor={promptEndDateId}>
                Ongoing end date
              </label>
              <input
                id={promptEndDateId}
                name="ongoing-migraine-end-date"
                type="date"
                className={styles.input}
                min={promptEntry.date}
                max={today}
                value={activePromptEndDate}
                onChange={(e) => {
                  setPromptDraft({
                    entryId: promptEntry.id,
                    endDate: e.target.value,
                    endTime: activePromptEndTime,
                    endNote: activePromptEndNote,
                  });
                  setPromptError(null);
                }}
              />
            </div>

            <div className={styles.noteField}>
              <label className={styles.fieldLabel} htmlFor={promptEndNoteId}>
                Ongoing end note (optional)
              </label>
              <input
                id={promptEndNoteId}
                name="ongoing-migraine-end-note"
                type="text"
                className={styles.input}
                placeholder="Optional note on how it ended or what helped..."
                value={activePromptEndNote}
                onChange={(e) => {
                  setPromptDraft({
                    entryId: promptEntry.id,
                    endDate: activePromptEndDate,
                    endTime: activePromptEndTime,
                    endNote: e.target.value,
                  });
                  setPromptError(null);
                }}
              />
            </div>

            <button type="submit" className={styles.submitBtn}>
              Save end time
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => {
                setDismissedOngoing((prev) => ({
                  ...prev,
                  [`${promptEntry.id}:${today}`]: true,
                }));
                setPromptError(null);
              }}
            >
              Still ongoing
            </button>
          </div>

          {promptError && (
            <p className={styles.error} role="alert">
              {promptError}
            </p>
          )}
        </form>
      )}

      {!isFuture ? (
        <form className={styles.checkinForm} onSubmit={handleSubmit} noValidate>
          <div className={styles.subBlock}>
            <p className={styles.subLabel}>Head / eyestrain migraine status</p>
            <div className={styles.statusRow} role="group" aria-label="Head and eyestrain status">
              {(
                [
                  { value: 'no', label: 'No' },
                  { value: 'cusp', label: 'Cusp' },
                  { value: 'yes', label: 'Yes' },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={styles.choiceBtn}
                  data-tone={option.value}
                  aria-pressed={selectedStatus === option.value}
                  onClick={() => handleSelectStatus(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {selectedStatus === 'yes' && (
            <div className={styles.subBlock}>
              <p className={styles.subLabel}>Pain scale (1 to 10 — required)</p>
              <div
                className={styles.painScale}
                role="group"
                aria-label="Migraine pain scale 1 to 10"
              >
                {PAIN_SCALE.map((item) => (
                  <button
                    key={item.score}
                    type="button"
                    className={styles.painBtn}
                    aria-pressed={selectedPain === item.score}
                    aria-label={`${item.score} — ${item.label}`}
                    onClick={() => {
                      setSelectedPain(item.score);
                      setError(null);
                    }}
                  >
                    <span className={styles.painScore}>{item.score}</span>
                    <span className={styles.painLabel}>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {(selectedStatus === 'cusp' || selectedStatus === 'yes') && (
            <div className={styles.fieldRow}>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor={startTimeId}>
                  Start time
                </label>
                <input
                  id={startTimeId}
                  name="migraine-start-time"
                  type="time"
                  className={styles.input}
                  value={draftStartTime}
                  onChange={(e) => {
                    setDraftStartTime(e.target.value);
                    setError(null);
                  }}
                />
              </div>

              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor={endTimeId}>
                  End time (leave blank if ongoing)
                </label>
                <input
                  id={endTimeId}
                  name="migraine-end-time"
                  type="time"
                  className={styles.input}
                  value={draftEndTime}
                  onChange={(e) => {
                    setDraftEndTime(e.target.value);
                    setError(null);
                  }}
                />
              </div>

              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor={endDateId}>
                  End date (optional)
                </label>
                <input
                  id={endDateId}
                  name="migraine-end-date"
                  type="date"
                  className={styles.input}
                  min={date}
                  max={today}
                  value={effectiveEndDate}
                  onChange={(e) => {
                    setDraftEndDateState({ forDate: date, value: e.target.value });
                    setError(null);
                  }}
                />
              </div>
            </div>
          )}

          {selectedStatus !== null && (
            <div className={styles.noteSubmitRow}>
              <div className={styles.noteField}>
                <label className={styles.fieldLabel} htmlFor={noteId}>
                  {selectedStatus === 'cusp'
                    ? 'Migraine note (required for Cusp)'
                    : 'Migraine note (optional)'}
                </label>
                <input
                  id={noteId}
                  name="migraine-checkin-note"
                  type="text"
                  className={styles.input}
                  placeholder={
                    selectedStatus === 'cusp'
                      ? 'Describe eyestrain or warning signs (required)...'
                      : 'Optional note on triggers, eyestrain, or symptoms...'
                  }
                  value={draftNote}
                  onChange={(e) => {
                    setDraftNote(e.target.value);
                    setError(null);
                  }}
                />
              </div>

              {selectedStatus !== 'no' && draftEndTime.trim() !== '' && (
                <div className={styles.noteField}>
                  <label className={styles.fieldLabel} htmlFor={endNoteId}>
                    End note (optional)
                  </label>
                  <input
                    id={endNoteId}
                    name="migraine-checkin-end-note"
                    type="text"
                    className={styles.input}
                    placeholder="Additional optional note on how it ended..."
                    value={draftEndNote}
                    onChange={(e) => {
                      setDraftEndNote(e.target.value);
                      setError(null);
                    }}
                  />
                </div>
              )}

              <button type="submit" className={styles.submitBtn}>
                Log migraine check-in
              </button>
            </div>
          )}
        </form>
      ) : (
        <p className={styles.notice} data-testid="migraine-future-notice">
          Migraine check-ins can be logged for Today and past dates, not future dates.
        </p>
      )}

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      {entries.length > 0 && (
        <ul className={styles.entryList} aria-label="Migraine entries for selected day">
          {entries.map((entry) => {
            const isEditing = editingEntryId === entry.id && editDraft !== null;
            const timeframe = formatEntryTimeframe(entry);
            const ongoing = isMigraineEntryOngoing(entry);

            const editStatusId = `${sectionId}-edit-${entry.id}-status`;
            const editPainId = `${sectionId}-edit-${entry.id}-pain`;
            const editStartId = `${sectionId}-edit-${entry.id}-start`;
            const editEndTimeId = `${sectionId}-edit-${entry.id}-end-time`;
            const editEndDateId = `${sectionId}-edit-${entry.id}-end-date`;
            const editNoteId = `${sectionId}-edit-${entry.id}-note`;
            const editEndNoteId = `${sectionId}-edit-${entry.id}-end-note`;

            return (
              <li key={entry.id} className={styles.entryCard} data-migraine-entry-id={entry.id}>
                <div className={styles.entryTop}>
                  <div className={styles.entryMeta}>
                    <span className={styles.entryTitle}>
                      {entry.status === 'no'
                        ? 'No — Clear'
                        : entry.status === 'cusp'
                          ? 'Cusp'
                          : `Yes — Pain ${entry.painScore} / 10`}
                    </span>
                    {timeframe && <span className={styles.entryTime}>{timeframe}</span>}
                    {ongoing && <span className={styles.cuspBadge}>Ongoing</span>}
                  </div>

                  <div className={styles.entryActions}>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => openEditForEntry(entry)}
                    >
                      Edit migraine entry
                    </button>
                    <button
                      type="button"
                      className={styles.dangerBtn}
                      onClick={() => {
                        onDeleteMigraineEntry(entry.id);
                        if (editingEntryId === entry.id) {
                          setEditingEntryId(null);
                          setEditDraft(null);
                        }
                      }}
                    >
                      Delete migraine entry
                    </button>
                  </div>
                </div>

                {entry.note &&
                  latestInlineNote?.entryId === entry.id &&
                  latestInlineNote.kind === 'onset' &&
                  !isEditing && <p className={styles.noteText}>{entry.note}</p>}
                {entry.endNote &&
                  latestInlineNote?.entryId === entry.id &&
                  latestInlineNote.kind === 'end' &&
                  !isEditing && <p className={styles.noteText}>End note: {entry.endNote}</p>}

                {isEditing && editDraft && (
                  <div className={styles.inlineEditor}>
                    <div className={styles.fieldRow}>
                      <div className={styles.field}>
                        <label className={styles.fieldLabel} htmlFor={editStatusId}>
                          Status
                        </label>
                        <select
                          id={editStatusId}
                          name={`migraine-edit-status-${entry.id}`}
                          className={styles.select}
                          value={editDraft.status}
                          onChange={(e) => {
                            const nextStatus = e.target.value as MigraineStatus;
                            setEditDraft((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    status: nextStatus,
                                    painScore: nextStatus === 'yes' ? (prev.painScore ?? 5) : null,
                                  }
                                : prev
                            );
                          }}
                        >
                          <option value="no">No</option>
                          <option value="cusp">Cusp</option>
                          <option value="yes">Yes</option>
                        </select>
                      </div>

                      {editDraft.status === 'yes' && (
                        <div className={styles.field}>
                          <label className={styles.fieldLabel} htmlFor={editPainId}>
                            Pain scale
                          </label>
                          <select
                            id={editPainId}
                            name={`migraine-edit-pain-${entry.id}`}
                            className={styles.select}
                            value={editDraft.painScore ?? ''}
                            onChange={(e) =>
                              setEditDraft((prev) =>
                                prev
                                  ? { ...prev, painScore: Number(e.target.value) as PainScore }
                                  : prev
                              )
                            }
                          >
                            {PAIN_SCALE.map((p) => (
                              <option key={p.score} value={p.score}>
                                {p.score} — {p.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {editDraft.status !== 'no' && (
                        <>
                          <div className={styles.field}>
                            <label className={styles.fieldLabel} htmlFor={editStartId}>
                              Edit start time
                            </label>
                            <input
                              id={editStartId}
                              name={`migraine-edit-start-${entry.id}`}
                              type="time"
                              className={styles.input}
                              value={editDraft.startTime}
                              onChange={(e) =>
                                setEditDraft((prev) =>
                                  prev ? { ...prev, startTime: e.target.value } : prev
                                )
                              }
                            />
                          </div>

                          <div className={styles.field}>
                            <label className={styles.fieldLabel} htmlFor={editEndTimeId}>
                              Edit end time
                            </label>
                            <input
                              id={editEndTimeId}
                              name={`migraine-edit-end-time-${entry.id}`}
                              type="time"
                              className={styles.input}
                              value={editDraft.endTime}
                              onChange={(e) =>
                                setEditDraft((prev) =>
                                  prev ? { ...prev, endTime: e.target.value } : prev
                                )
                              }
                            />
                          </div>

                          <div className={styles.field}>
                            <label className={styles.fieldLabel} htmlFor={editEndDateId}>
                              Edit end date
                            </label>
                            <input
                              id={editEndDateId}
                              name={`migraine-edit-end-date-${entry.id}`}
                              type="date"
                              className={styles.input}
                              min={entry.date}
                              max={today}
                              value={editDraft.endDate}
                              onChange={(e) =>
                                setEditDraft((prev) =>
                                  prev ? { ...prev, endDate: e.target.value } : prev
                                )
                              }
                            />
                          </div>
                        </>
                      )}
                    </div>

                    <div className={styles.noteSubmitRow}>
                      <div className={styles.noteField}>
                        <label className={styles.fieldLabel} htmlFor={editNoteId}>
                          {editDraft.status === 'cusp' ? 'Edit note (required)' : 'Edit note'}
                        </label>
                        <input
                          id={editNoteId}
                          name={`migraine-edit-note-${entry.id}`}
                          type="text"
                          className={styles.input}
                          value={editDraft.note}
                          onChange={(e) =>
                            setEditDraft((prev) =>
                              prev ? { ...prev, note: e.target.value } : prev
                            )
                          }
                        />
                      </div>

                      {editDraft.status !== 'no' && editDraft.endTime.trim() !== '' && (
                        <div className={styles.noteField}>
                          <label className={styles.fieldLabel} htmlFor={editEndNoteId}>
                            Edit end note (optional)
                          </label>
                          <input
                            id={editEndNoteId}
                            name={`migraine-edit-end-note-${entry.id}`}
                            type="text"
                            className={styles.input}
                            value={editDraft.endNote}
                            onChange={(e) =>
                              setEditDraft((prev) =>
                                prev ? { ...prev, endNote: e.target.value } : prev
                              )
                            }
                          />
                        </div>
                      )}

                      <button
                        type="button"
                        className={styles.submitBtn}
                        onClick={() => {
                          const hasEndTime =
                            editDraft.status !== 'no' && editDraft.endTime.trim() !== '';
                          const res = onUpdateMigraine(entry.id, {
                            date: entry.date,
                            status: editDraft.status,
                            painScore: editDraft.status === 'yes' ? editDraft.painScore : undefined,
                            startTime: editDraft.status === 'no' ? undefined : editDraft.startTime,
                            endDate: hasEndTime ? editDraft.endDate : undefined,
                            endTime: editDraft.status === 'no' ? undefined : editDraft.endTime,
                            note: editDraft.note,
                            endNote: hasEndTime ? editDraft.endNote : undefined,
                          });
                          if (!res.ok) {
                            setError(res.error);
                          } else {
                            setEditingEntryId(null);
                            setEditDraft(null);
                            setError(null);
                          }
                        }}
                      >
                        Save migraine entry
                      </button>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={() => {
                          setEditingEntryId(null);
                          setEditDraft(null);
                          setError(null);
                        }}
                      >
                        Cancel edit
                      </button>
                    </div>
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
