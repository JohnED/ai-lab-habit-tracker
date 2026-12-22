import { useId, useMemo, useState, type FormEvent } from 'react';
import {
  MOOD_SCALE,
  formatMoodAverage,
  getDailyMoodSummary,
  getMoodDefinition,
  getMoodEntriesForDate,
  isMoodScoreEditable,
  type DateKey,
  type MoodEntry,
  type MoodScore,
  type MoodState,
  type Result,
} from '../domain/habits';
import styles from './MoodSection.module.css';

interface MoodSectionProps {
  moodState: MoodState;
  date: DateKey;
  today: DateKey;
  nowMs: number;
  onLogMood: (score: MoodScore, noteText?: string) => Result<MoodEntry>;
  onUpdateMoodScore: (entryId: string, score: MoodScore) => Result<MoodEntry>;
  onDeleteMoodEntry: (entryId: string) => void;
  onSaveMoodNote: (entryId: string, noteText: string) => Result<MoodEntry>;
  onDeleteMoodNote: (entryId: string) => void;
}

function formatEntryTime(createdAt: string): string {
  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function MoodSection({
  moodState,
  date,
  today,
  nowMs,
  onLogMood,
  onUpdateMoodScore,
  onDeleteMoodEntry,
  onSaveMoodNote,
  onDeleteMoodNote,
}: MoodSectionProps) {
  const moodSectionId = useId();
  const checkinNoteId = `${moodSectionId}-checkin-note`;
  const [selectedScore, setSelectedScore] = useState<MoodScore | null>(null);
  const [hoveredScore, setHoveredScore] = useState<MoodScore | null>(null);
  const [draftNote, setDraftNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [editingScoreId, setEditingScoreId] = useState<string | null>(null);
  const [scoreDraft, setScoreDraft] = useState<MoodScore>(6);

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const isToday = date === today;
  const entries = useMemo(() => getMoodEntriesForDate(moodState, date), [moodState, date]);
  const summary = useMemo(() => getDailyMoodSummary(moodState, date), [moodState, date]);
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
    return score ? getMoodDefinition(score) : null;
  }, [hoveredScore, selectedScore]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isToday) return;
    if (selectedScore === null) {
      setError('Select a mood from 1 to 10 before logging.');
      return;
    }
    const res = onLogMood(selectedScore, draftNote);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setSelectedScore(null);
    setDraftNote('');
    setError(null);
  };

  return (
    <section className={styles.section} aria-label="Mood tracker">
      <div className={styles.header}>
        <h2 className={styles.heading}>Mood Check-In</h2>
        {summary.average !== null ? (
          <span className={styles.avgBadge} data-testid="daily-mood-average">
            Avg {formatMoodAverage(summary.average)} / 10 ({summary.count}{' '}
            {summary.count === 1 ? 'check-in' : 'check-ins'})
          </span>
        ) : (
          <span className={styles.emptyBadge} data-testid="daily-mood-average">
            No mood check-ins
          </span>
        )}
      </div>

      {isToday ? (
        <form className={styles.checkinForm} onSubmit={handleSubmit}>
          <div className={styles.scale} role="group" aria-label="Mood scale 1 to 10">
            {MOOD_SCALE.map((mood) => {
              const selected = selectedScore === mood.score;
              return (
                <button
                  key={mood.score}
                  type="button"
                  className={styles.moodBtn}
                  aria-pressed={selected}
                  aria-label={`${mood.score} — ${mood.label}: ${mood.description}`}
                  title={`${mood.score} — ${mood.label}: ${mood.description}`}
                  onClick={() => {
                    setSelectedScore(mood.score);
                    setError(null);
                  }}
                  onMouseEnter={() => setHoveredScore(mood.score)}
                  onMouseLeave={() => setHoveredScore(null)}
                  onFocus={() => setHoveredScore(mood.score)}
                  onBlur={() => setHoveredScore(null)}
                >
                  <span className={styles.moodEmoji} aria-hidden="true">
                    {mood.emoji}
                  </span>
                  <span className={styles.moodScore}>{mood.score}</span>
                  <span className={styles.moodLabel}>{mood.label}</span>
                </button>
              );
            })}
          </div>

          <p className={styles.descriptionBar} data-testid="mood-scale-description">
            {activePreview
              ? `${activePreview.score} — ${activePreview.label}: ${activePreview.description}`
              : 'Select a mood from 1 (Devastated) to 10 (Thriving) to log a real-time check-in.'}
          </p>

          <div className={styles.noteSubmitRow}>
            <label className="sr-only" htmlFor={checkinNoteId}>
              Optional mood note
            </label>
            <input
              id={checkinNoteId}
              name="mood-checkin-note"
              type="text"
              className={styles.noteInput}
              placeholder="Optional note for this check-in..."
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
            />
            <button type="submit" className={styles.submitBtn}>
              Log mood
            </button>
          </div>
        </form>
      ) : (
        <p className={styles.notice} data-testid="mood-realtime-notice">
          Mood check-ins are real-time only and can only be logged for Today. You can still review
          entries and add, edit, or delete notes.
        </p>
      )}

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      {entries.length > 0 && (
        <ul className={styles.entryList} aria-label="Mood entries for selected day">
          {entries.map((entry) => {
            const def = getMoodDefinition(entry.score);
            const editable = isMoodScoreEditable(entry, nowMs);
            const isEditingScore = editingScoreId === entry.id && editable;
            const isEditingNote = editingNoteId === entry.id;
            const entryScoreId = `${moodSectionId}-entry-${entry.id}-score`;
            const entryNoteId = `${moodSectionId}-entry-${entry.id}-note`;

            return (
              <li key={entry.id} className={styles.entryCard} data-mood-entry-id={entry.id}>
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
                          ? 'Edit mood score within 15 minutes of creation'
                          : 'Mood score is locked 15 minutes after creation'
                      }
                      onClick={() => {
                        setEditingScoreId(entry.id);
                        setScoreDraft(entry.score);
                        setError(null);
                      }}
                    >
                      Edit mood score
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
                          onDeleteMoodNote(entry.id);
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
                        onDeleteMoodEntry(entry.id);
                        if (editingScoreId === entry.id) setEditingScoreId(null);
                        if (editingNoteId === entry.id) setEditingNoteId(null);
                      }}
                    >
                      Delete mood entry
                    </button>
                  </div>
                </div>

                {isEditingScore && (
                  <div className={styles.inlineEditor}>
                    <label className="sr-only" htmlFor={entryScoreId}>
                      Updated mood score
                    </label>
                    <select
                      id={entryScoreId}
                      name={`mood-entry-score-${entry.id}`}
                      className={styles.scoreSelect}
                      value={scoreDraft}
                      onChange={(e) => setScoreDraft(Number(e.target.value) as MoodScore)}
                    >
                      {MOOD_SCALE.map((m) => (
                        <option key={m.score} value={m.score}>
                          {m.score} — {m.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className={styles.submitBtn}
                      onClick={() => {
                        const res = onUpdateMoodScore(entry.id, scoreDraft);
                        if (!res.ok) {
                          setError(res.error);
                        } else {
                          setEditingScoreId(null);
                          setError(null);
                        }
                      }}
                    >
                      Save mood score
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
                      Mood entry note
                    </label>
                    <input
                      id={entryNoteId}
                      name={`mood-entry-note-${entry.id}`}
                      type="text"
                      className={styles.noteInput}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                    />
                    <button
                      type="button"
                      className={styles.submitBtn}
                      onClick={() => {
                        const res = onSaveMoodNote(entry.id, noteDraft);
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
    </section>
  );
}
