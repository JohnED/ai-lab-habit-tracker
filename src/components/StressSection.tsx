import { useId, useMemo, useState, type FormEvent } from 'react';
import {
  STRESS_DOMAINS,
  STRESS_DOMAIN_LABELS,
  STRESS_SCALE,
  formatStressAverage,
  getDailyStressSummary,
  getStressDefinition,
  getStressEntriesForDate,
  isStressScoreEditable,
  type DateKey,
  type Result,
  type StressDomain,
  type StressEntry,
  type StressScore,
  type StressState,
} from '../domain/habits';
import styles from './StressSection.module.css';

interface StressSectionProps {
  stressState: StressState;
  date: DateKey;
  today: DateKey;
  nowMs: number;
  onLogStress: (domain: StressDomain, score: StressScore, noteText?: string) => Result<StressEntry>;
  onUpdateStressScore: (entryId: string, score: StressScore) => Result<StressEntry>;
  onDeleteStressEntry: (entryId: string) => void;
  onSaveStressNote: (entryId: string, noteText: string) => Result<StressEntry>;
  onDeleteStressNote: (entryId: string) => void;
}

interface StressDomainPanelProps extends StressSectionProps {
  domain: StressDomain;
  sectionId: string;
}

function formatEntryTime(createdAt: string): string {
  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function StressDomainPanel({
  domain,
  sectionId,
  stressState,
  date,
  today,
  nowMs,
  onLogStress,
  onUpdateStressScore,
  onDeleteStressEntry,
  onSaveStressNote,
  onDeleteStressNote,
}: StressDomainPanelProps) {
  const domainLabel = STRESS_DOMAIN_LABELS[domain];
  const domainLabelLower = domainLabel.toLowerCase();
  const checkinNoteId = `${sectionId}-${domain}-checkin-note`;

  const [selectedScore, setSelectedScore] = useState<StressScore | null>(null);
  const [hoveredScore, setHoveredScore] = useState<StressScore | null>(null);
  const [draftNote, setDraftNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [editingScoreId, setEditingScoreId] = useState<string | null>(null);
  const [scoreDraft, setScoreDraft] = useState<StressScore>(5);

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const isToday = date === today;
  const entries = useMemo(
    () => getStressEntriesForDate(stressState, domain, date),
    [stressState, domain, date]
  );
  const summary = useMemo(
    () => getDailyStressSummary(stressState, domain, date),
    [stressState, domain, date]
  );
  const latestNoteEntryId = useMemo(() => {
    let latestId: string | null = null;
    let latestMs = -Infinity;
    for (const entry of entries) {
      if (!entry.note?.text.trim()) continue;
      const ms = Date.parse(entry.note.createdAt || entry.createdAt);
      const sortMs = Number.isNaN(ms) ? 0 : ms;
      if (sortMs >= latestMs) {
        latestMs = sortMs;
        latestId = entry.id;
      }
    }
    return latestId;
  }, [entries]);

  const activePreview = useMemo(() => {
    const score = hoveredScore ?? selectedScore;
    return score ? getStressDefinition(score) : null;
  }, [hoveredScore, selectedScore]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isToday) return;
    if (selectedScore === null) {
      setError(`Select a ${domainLabelLower} score from 1 to 10 before logging.`);
      return;
    }
    const res = onLogStress(domain, selectedScore, draftNote);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setSelectedScore(null);
    setDraftNote('');
    setError(null);
  };

  return (
    <div className={styles.panel} role="region" aria-label={`${domainLabel} tracker`}>
      <div className={styles.panelHeader}>
        <h3 className={styles.panelHeading}>{domainLabel}</h3>
        {summary.average !== null ? (
          <span className={styles.avgBadge} data-testid={`daily-${domain}-stress-average`}>
            Avg {formatStressAverage(summary.average)} / 10 ({summary.count}{' '}
            {summary.count === 1 ? 'check-in' : 'check-ins'})
          </span>
        ) : (
          <span className={styles.emptyBadge} data-testid={`daily-${domain}-stress-average`}>
            No {domainLabelLower} check-ins
          </span>
        )}
      </div>

      {isToday ? (
        <form className={styles.checkinForm} onSubmit={handleSubmit}>
          <div className={styles.scale} role="group" aria-label={`${domainLabel} scale 1 to 10`}>
            {STRESS_SCALE.map((item) => {
              const selected = selectedScore === item.score;
              return (
                <button
                  key={item.score}
                  type="button"
                  className={styles.stressBtn}
                  aria-pressed={selected}
                  aria-label={`${item.score} — ${item.label}: ${item.description}`}
                  title={`${item.score} — ${item.label}: ${item.description}`}
                  onClick={() => {
                    setSelectedScore(item.score);
                    setError(null);
                  }}
                  onMouseEnter={() => setHoveredScore(item.score)}
                  onMouseLeave={() => setHoveredScore(null)}
                  onFocus={() => setHoveredScore(item.score)}
                  onBlur={() => setHoveredScore(null)}
                >
                  <span className={styles.stressEmoji} aria-hidden="true">
                    {item.emoji}
                  </span>
                  <span className={styles.stressScore}>{item.score}</span>
                  <span className={styles.stressLabel}>{item.label}</span>
                </button>
              );
            })}
          </div>

          <p className={styles.descriptionBar} data-testid={`${domain}-stress-scale-description`}>
            {activePreview
              ? `${activePreview.score} — ${activePreview.label}: ${activePreview.description}`
              : `Select a ${domainLabelLower} level from 1 (Calm) to 10 (Overwhelmed) to log a real-time check-in.`}
          </p>

          <div className={styles.noteSubmitRow}>
            <label className="sr-only" htmlFor={checkinNoteId}>
              Optional {domainLabelLower} note
            </label>
            <input
              id={checkinNoteId}
              name={`stress-${domain}-checkin-note`}
              type="text"
              className={styles.noteInput}
              placeholder={`Optional ${domainLabelLower} note...`}
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
            />
            <button type="submit" className={styles.submitBtn}>
              Log {domainLabelLower}
            </button>
          </div>
        </form>
      ) : (
        <p className={styles.notice} data-testid={`${domain}-stress-realtime-notice`}>
          {domainLabel} check-ins are real-time only and can only be logged for Today. You can still
          review entries and add, edit, or delete notes.
        </p>
      )}

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      {entries.length > 0 && (
        <ul className={styles.entryList} aria-label={`${domainLabel} entries for selected day`}>
          {entries.map((entry) => {
            const def = getStressDefinition(entry.score);
            const editable = isStressScoreEditable(entry, nowMs);
            const isEditingScore = editingScoreId === entry.id && editable;
            const isEditingNote = editingNoteId === entry.id;
            const entryScoreId = `${sectionId}-${domain}-entry-${entry.id}-score`;
            const entryNoteId = `${sectionId}-${domain}-entry-${entry.id}-note`;

            return (
              <li
                key={entry.id}
                className={styles.entryCard}
                data-stress-entry-id={entry.id}
                data-stress-domain={entry.domain}
              >
                <div className={styles.entryTop}>
                  <div className={styles.entryMeta}>
                    <span className={styles.entryTime}>{formatEntryTime(entry.createdAt)}</span>
                    <span className={styles.entryTitle}>
                      <span aria-hidden="true">{def.emoji}</span> {entry.score} — {def.label}
                    </span>
                    <span className={editable ? styles.editableBadge : styles.lockedBadge}>
                      {editable ? 'Score editable' : 'Score locked'}
                    </span>
                  </div>

                  <div className={styles.entryActions}>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      disabled={!editable}
                      title={
                        editable
                          ? `Edit ${domainLabelLower} score within 15 minutes of creation`
                          : `${domainLabel} score is locked 15 minutes after creation`
                      }
                      onClick={() => {
                        setEditingScoreId(entry.id);
                        setScoreDraft(entry.score);
                        setError(null);
                      }}
                    >
                      Edit {domainLabelLower} score
                    </button>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => {
                        setEditingNoteId(entry.id);
                        setNoteDraft(entry.note?.text ?? '');
                        setError(null);
                      }}
                    >
                      {entry.note ? 'Edit note' : 'Add note'}
                    </button>
                    {entry.note && (
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        onClick={() => {
                          onDeleteStressNote(entry.id);
                          if (editingNoteId === entry.id) setEditingNoteId(null);
                        }}
                      >
                        Delete note
                      </button>
                    )}
                    <button
                      type="button"
                      className={styles.dangerBtn}
                      onClick={() => {
                        onDeleteStressEntry(entry.id);
                        if (editingScoreId === entry.id) setEditingScoreId(null);
                        if (editingNoteId === entry.id) setEditingNoteId(null);
                      }}
                    >
                      Delete {domainLabelLower} entry
                    </button>
                  </div>
                </div>

                {isEditingScore && (
                  <div className={styles.inlineEditor}>
                    <label className="sr-only" htmlFor={entryScoreId}>
                      Updated {domainLabelLower} score
                    </label>
                    <select
                      id={entryScoreId}
                      name={`stress-${domain}-entry-score-${entry.id}`}
                      className={styles.scoreSelect}
                      value={scoreDraft}
                      onChange={(e) => setScoreDraft(Number(e.target.value) as StressScore)}
                    >
                      {STRESS_SCALE.map((item) => (
                        <option key={item.score} value={item.score}>
                          {item.score} — {item.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className={styles.submitBtn}
                      onClick={() => {
                        const res = onUpdateStressScore(entry.id, scoreDraft);
                        if (!res.ok) {
                          setError(res.error);
                        } else {
                          setEditingScoreId(null);
                          setError(null);
                        }
                      }}
                    >
                      Save {domainLabelLower} score
                    </button>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => setEditingScoreId(null)}
                    >
                      Cancel score edit
                    </button>
                  </div>
                )}

                {entry.note && entry.id === latestNoteEntryId && !isEditingNote && (
                  <p className={styles.noteText}>{entry.note.text}</p>
                )}

                {isEditingNote && (
                  <div className={styles.inlineEditor}>
                    <label className="sr-only" htmlFor={entryNoteId}>
                      {domainLabel} entry note
                    </label>
                    <input
                      id={entryNoteId}
                      name={`stress-${domain}-entry-note-${entry.id}`}
                      type="text"
                      className={styles.noteInput}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                    />
                    <button
                      type="button"
                      className={styles.submitBtn}
                      onClick={() => {
                        const res = onSaveStressNote(entry.id, noteDraft);
                        if (!res.ok) {
                          setError(res.error);
                        } else {
                          setEditingNoteId(null);
                          setError(null);
                        }
                      }}
                    >
                      Save note
                    </button>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => setEditingNoteId(null)}
                    >
                      Cancel note edit
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function StressSection(props: StressSectionProps) {
  const sectionId = useId();

  return (
    <section className={styles.section} aria-label="Stress tracker">
      <div className={styles.sectionHeader}>
        <h2 className={styles.heading}>Stress Check-Ins</h2>
        <p className={styles.subtitle}>1 = Calm · 10 = Overwhelmed · Real-time only</p>
      </div>
      <div className={styles.domainGrid}>
        {STRESS_DOMAINS.map((domain) => (
          <StressDomainPanel key={domain} domain={domain} sectionId={sectionId} {...props} />
        ))}
      </div>
    </section>
  );
}
