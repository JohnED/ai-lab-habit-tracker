import { formatDisplayDate, formatLocalDate, getDateRange } from './dates';
import { err, ok, type DateKey, type Result } from './types';

export type MoodScore = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export interface MoodDefinition {
  readonly score: MoodScore;
  readonly label: string;
  readonly description: string;
  readonly emoji: string;
}

export const MOOD_SCALE: readonly MoodDefinition[] = [
  {
    score: 1,
    label: 'Devastated',
    description: 'Deeply overwhelmed, defeated, or hit hard by a setback.',
    emoji: '😭',
  },
  {
    score: 2,
    label: 'Exhausted',
    description: 'Mentally or physically worn out, running on empty.',
    emoji: '😫',
  },
  {
    score: 3,
    label: 'Anxious',
    description: 'Tense, worried, restless, or carrying low-grade stress.',
    emoji: '😰',
  },
  {
    score: 4,
    label: 'Down',
    description: 'Subdued, flat, or mildly disheartened without a sharp crisis.',
    emoji: '😔',
  },
  {
    score: 5,
    label: 'Unsettled',
    description: 'Slightly off-kilter, distracted, or waiting for momentum to click.',
    emoji: '😕',
  },
  {
    score: 6,
    label: 'Neutral',
    description: 'Even-keeled, balanced, and neither particularly down nor lifted.',
    emoji: '😐',
  },
  {
    score: 7,
    label: 'Content',
    description: 'Relaxed, settled, and comfortable with how things are going.',
    emoji: '🙂',
  },
  {
    score: 8,
    label: 'Focused',
    description: 'Clear-headed, engaged, and ready to get things done.',
    emoji: '🧐',
  },
  {
    score: 9,
    label: 'Energised',
    description: 'Positive, buoyed, and feeling good momentum.',
    emoji: '😄',
  },
  {
    score: 10,
    label: 'Thriving',
    description: 'Joyful, inspired, and firing on all cylinders.',
    emoji: '🤩',
  },
] as const;

export const MOOD_EDIT_WINDOW_MS = 15 * 60 * 1000;
export const MOOD_TREND_DAYS = 30;
export const MAX_MOOD_NOTE_LENGTH = 4000;

export interface MoodNote {
  readonly text: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface MoodEntry {
  readonly id: string;
  score: MoodScore;
  /** ISO-8601 timestamp captured at submission (`now`). */
  readonly createdAt: string;
  /** Local YYYY-MM-DD date key for daily grouping and future heatmap aggregation. */
  readonly date: DateKey;
  /** Local day of week: 0 (Sunday) through 6 (Saturday). */
  readonly dayOfWeek: number;
  /** Local hour of day: 0 through 23. */
  readonly hourOfDay: number;
  note?: MoodNote;
}

export interface MoodState {
  version: 1;
  entries: MoodEntry[];
}

export interface MoodStateResult<T = void> {
  state: MoodState;
  result: Result<T>;
}

export interface DailyMoodSummary {
  date: DateKey;
  average: number | null;
  count: number;
  level: 'empty' | 'low' | 'mid' | 'high';
}

export interface MoodJournalRecord {
  entryId: string;
  entryCreatedAt: string;
  date: DateKey;
  moodScore: MoodScore;
  noteText: string;
  noteCreatedAt: string;
  noteUpdatedAt: string;
}

export function isMoodScore(value: unknown): value is MoodScore {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 10;
}

export function getMoodDefinition(score: MoodScore): MoodDefinition {
  return MOOD_SCALE[score - 1];
}

export function createEmptyMoodState(): MoodState {
  return { version: 1, entries: [] };
}

export function isMoodScoreEditable(
  entry: Pick<MoodEntry, 'createdAt'>,
  nowMs: number = Date.now()
): boolean {
  const createdMs = Date.parse(entry.createdAt);
  if (Number.isNaN(createdMs)) return false;
  const elapsed = nowMs - createdMs;
  return elapsed >= 0 && elapsed < MOOD_EDIT_WINDOW_MS;
}

function createMoodEntryId(now: Date): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return globalThis.crypto.randomUUID();
  }
  return `mood-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Logs a real-time mood entry timestamped at `now`, never for retrospective or future dates. */
export function logMoodEntry(
  state: MoodState,
  score: MoodScore,
  noteText?: string,
  now: Date = new Date(),
  id?: string
): MoodStateResult<MoodEntry> {
  if (!isMoodScore(score)) {
    return { state, result: err('Mood score must be a whole number from 1 to 10.') };
  }
  if (Number.isNaN(now.getTime())) {
    return { state, result: err('Invalid check-in timestamp.') };
  }

  const createdAt = now.toISOString();
  const trimmedNote = noteText?.trim() ?? '';
  if (trimmedNote.length > MAX_MOOD_NOTE_LENGTH) {
    return {
      state,
      result: err(`Mood note must be ${MAX_MOOD_NOTE_LENGTH} characters or fewer.`),
    };
  }
  const entry: MoodEntry = {
    id: id?.trim() || createMoodEntryId(now),
    score,
    createdAt,
    date: formatLocalDate(now),
    dayOfWeek: now.getDay(),
    hourOfDay: now.getHours(),
    ...(trimmedNote
      ? {
          note: {
            text: trimmedNote,
            createdAt,
            updatedAt: createdAt,
          },
        }
      : {}),
  };

  return {
    state: { ...state, entries: [...state.entries, entry] },
    result: ok(entry),
  };
}

/** Updates an entry's mood score only while within 15 minutes of creation. */
export function updateMoodScore(
  state: MoodState,
  entryId: string,
  score: MoodScore,
  now: Date = new Date()
): MoodStateResult<MoodEntry> {
  if (!isMoodScore(score)) {
    return { state, result: err('Mood score must be a whole number from 1 to 10.') };
  }
  const existing = state.entries.find((e) => e.id === entryId);
  if (!existing) {
    return { state, result: err('Mood entry not found.') };
  }
  if (!isMoodScoreEditable(existing, now.getTime())) {
    return { state, result: err('Mood score can only be edited within 15 minutes of creation.') };
  }

  const updated: MoodEntry = { ...existing, score };
  return {
    state: {
      ...state,
      entries: state.entries.map((e) => (e.id === entryId ? updated : e)),
    },
    result: ok(updated),
  };
}

/** Deletes a mood entry at any time without time-window restrictions. */
export function deleteMoodEntry(state: MoodState, entryId: string): MoodState {
  const nextEntries = state.entries.filter((e) => e.id !== entryId);
  return nextEntries.length === state.entries.length ? state : { ...state, entries: nextEntries };
}

/** Adds, edits, or clears a note on a mood entry at any time while keeping chronological metadata. */
export function saveMoodNote(
  state: MoodState,
  entryId: string,
  noteText: string,
  now: Date = new Date()
): MoodStateResult<MoodEntry> {
  const existing = state.entries.find((e) => e.id === entryId);
  if (!existing) {
    return { state, result: err('Mood entry not found.') };
  }
  if (Number.isNaN(now.getTime())) {
    return { state, result: err('Invalid note timestamp.') };
  }

  const trimmed = noteText.trim();
  if (trimmed.length > MAX_MOOD_NOTE_LENGTH) {
    return {
      state,
      result: err(`Mood note must be ${MAX_MOOD_NOTE_LENGTH} characters or fewer.`),
    };
  }
  const nowIso = now.toISOString();
  let updated: MoodEntry;

  if (!trimmed) {
    const { note: _removed, ...rest } = existing;
    updated = rest;
  } else {
    updated = {
      ...existing,
      note: {
        text: trimmed,
        createdAt: existing.note?.createdAt ?? nowIso,
        updatedAt: nowIso,
      },
    };
  }

  return {
    state: {
      ...state,
      entries: state.entries.map((e) => (e.id === entryId ? updated : e)),
    },
    result: ok(updated),
  };
}

/** Removes a mood entry's note at any time without modifying its score or entry timestamps. */
export function deleteMoodNote(state: MoodState, entryId: string): MoodState {
  let changed = false;
  const entries = state.entries.map((entry) => {
    if (entry.id !== entryId || !entry.note) return entry;
    changed = true;
    const { note: _removed, ...rest } = entry;
    return rest;
  });
  return changed ? { ...state, entries } : state;
}

export function getMoodEntriesForDate(state: MoodState, date: DateKey): MoodEntry[] {
  return state.entries
    .filter((entry) => entry.date === date)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Extracts journal-ready chronological note records with entry and note timestamps. */
export function getChronologicalMoodNotes(state: MoodState): MoodJournalRecord[] {
  return state.entries
    .filter((entry): entry is MoodEntry & { note: MoodNote } => Boolean(entry.note))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((entry) => ({
      entryId: entry.id,
      entryCreatedAt: entry.createdAt,
      date: entry.date,
      moodScore: entry.score,
      noteText: entry.note.text,
      noteCreatedAt: entry.note.createdAt,
      noteUpdatedAt: entry.note.updatedAt,
    }));
}

export function getDailyMoodSummary(state: MoodState, date: DateKey): DailyMoodSummary {
  const entries = state.entries.filter((entry) => entry.date === date);
  if (entries.length === 0) {
    return { date, average: null, count: 0, level: 'empty' };
  }
  const sum = entries.reduce((acc, entry) => acc + entry.score, 0);
  const average = Math.round((sum / entries.length) * 10) / 10;
  const level: DailyMoodSummary['level'] = average < 4.5 ? 'low' : average < 7.5 ? 'mid' : 'high';
  return { date, average, count: entries.length, level };
}

export function getMoodTrendDays(
  state: MoodState,
  today: DateKey,
  totalDays: number = MOOD_TREND_DAYS
): DailyMoodSummary[] {
  return getDateRange(today, totalDays).map((date) => getDailyMoodSummary(state, date));
}

export function formatMoodAverage(average: number): string {
  return average.toFixed(1);
}

export function describeMoodDay(summary: DailyMoodSummary): string {
  const label = formatDisplayDate(summary.date);
  if (summary.average === null) {
    return `${label}: No mood check-ins`;
  }
  const unit = summary.count === 1 ? 'check-in' : 'check-ins';
  return `${label}: Avg mood ${formatMoodAverage(summary.average)} / 10 (${summary.count} ${unit})`;
}
