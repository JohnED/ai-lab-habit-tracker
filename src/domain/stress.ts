import { formatDisplayDate, formatLocalDate, getDateRange } from './dates';
import { err, ok, type DateKey, type Result } from './types';

export type StressDomain = 'work' | 'home';
export type StressScore = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export const STRESS_DOMAINS: readonly StressDomain[] = ['work', 'home'] as const;

export const STRESS_DOMAIN_LABELS: Record<StressDomain, string> = {
  work: 'Work Stress',
  home: 'Home Stress',
};

export interface StressScaleDefinition {
  readonly score: StressScore;
  readonly label: string;
  readonly description: string;
  readonly emoji: string;
}

export const STRESS_SCALE: readonly StressScaleDefinition[] = [
  {
    score: 1,
    label: 'Calm',
    description: 'Demands feel minimal, peaceful, and completely within your stride.',
    emoji: '🌿',
  },
  {
    score: 2,
    label: 'Unhurried',
    description: 'Light, steady demands with plenty of breathing room.',
    emoji: '🍃',
  },
  {
    score: 3,
    label: 'Composed',
    description: 'Normal everyday responsibilities handled comfortably without tension.',
    emoji: '😌',
  },
  {
    score: 4,
    label: 'Engaged',
    description: 'Noticeable workload or responsibilities, actively managed without strain.',
    emoji: '🙂',
  },
  {
    score: 5,
    label: 'Stretched',
    description: 'Moderate demands requiring steady effort and attention to stay on top.',
    emoji: '😐',
  },
  {
    score: 6,
    label: 'Pressured',
    description: 'Competing demands or tight expectations creating noticeable mental tension.',
    emoji: '😬',
  },
  {
    score: 7,
    label: 'Strained',
    description: 'Heavy load pushing against your bandwidth; hard to fully switch off.',
    emoji: '😓',
  },
  {
    score: 8,
    label: 'Taxed',
    description: 'High, draining demands leaving very little margin for interruption.',
    emoji: '😣',
  },
  {
    score: 9,
    label: 'Overloaded',
    description: 'Excessive pressure exceeding comfortable capacity and causing acute strain.',
    emoji: '😫',
  },
  {
    score: 10,
    label: 'Overwhelmed',
    description: 'Maximum perceived strain; demands feel unsustainable and all-consuming.',
    emoji: '🤯',
  },
] as const;

export const STRESS_EDIT_WINDOW_MS = 15 * 60 * 1000;
export const STRESS_TREND_DAYS = 30;
export const MAX_STRESS_NOTE_LENGTH = 4000;

export interface StressNote {
  readonly text: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface StressEntry {
  readonly id: string;
  readonly domain: StressDomain;
  score: StressScore;
  /** ISO-8601 timestamp captured at submission (`now`). */
  readonly createdAt: string;
  /** Local YYYY-MM-DD date key for daily grouping and future heatmap aggregation. */
  readonly date: DateKey;
  /** Local day of week: 0 (Sunday) through 6 (Saturday). */
  readonly dayOfWeek: number;
  /** Local hour of day: 0 through 23. */
  readonly hourOfDay: number;
  note?: StressNote;
}

export interface StressState {
  version: 1;
  entries: StressEntry[];
}

export interface StressStateResult<T = void> {
  state: StressState;
  result: Result<T>;
}

export interface DailyStressSummary {
  date: DateKey;
  domain: StressDomain;
  average: number | null;
  count: number;
  level: 'empty' | 'low' | 'mid' | 'high';
}

export interface StressJournalRecord {
  entryId: string;
  entryCreatedAt: string;
  date: DateKey;
  domain: StressDomain;
  stressScore: StressScore;
  noteText: string;
  noteCreatedAt: string;
  noteUpdatedAt: string;
}

export function isStressDomain(value: unknown): value is StressDomain {
  return value === 'work' || value === 'home';
}

export function isStressScore(value: unknown): value is StressScore {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 10;
}

export function getStressDefinition(score: StressScore): StressScaleDefinition {
  return STRESS_SCALE[score - 1];
}

export function createEmptyStressState(): StressState {
  return { version: 1, entries: [] };
}

export function isStressScoreEditable(
  entry: Pick<StressEntry, 'createdAt'>,
  nowMs: number = Date.now()
): boolean {
  const createdMs = Date.parse(entry.createdAt);
  if (Number.isNaN(createdMs)) return false;
  const elapsed = nowMs - createdMs;
  return elapsed >= 0 && elapsed < STRESS_EDIT_WINDOW_MS;
}

function createStressEntryId(domain: StressDomain, now: Date): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return globalThis.crypto.randomUUID();
  }
  return `stress-${domain}-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Logs a real-time stress entry timestamped at `now`, never for retrospective or future dates. */
export function logStressEntry(
  state: StressState,
  domain: StressDomain,
  score: StressScore,
  noteText?: string,
  now: Date = new Date(),
  id?: string
): StressStateResult<StressEntry> {
  if (!isStressDomain(domain)) {
    return { state, result: err('Stress domain must be either work or home.') };
  }
  if (!isStressScore(score)) {
    return { state, result: err('Stress score must be a whole number from 1 to 10.') };
  }
  if (Number.isNaN(now.getTime())) {
    return { state, result: err('Invalid check-in timestamp.') };
  }

  const createdAt = now.toISOString();
  const trimmedNote = noteText?.trim() ?? '';
  if (trimmedNote.length > MAX_STRESS_NOTE_LENGTH) {
    return {
      state,
      result: err(`Stress note must be ${MAX_STRESS_NOTE_LENGTH} characters or fewer.`),
    };
  }
  const entry: StressEntry = {
    id: id?.trim() || createStressEntryId(domain, now),
    domain,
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

/** Updates an entry's stress score only while within 15 minutes of creation. */
export function updateStressScore(
  state: StressState,
  entryId: string,
  score: StressScore,
  now: Date = new Date()
): StressStateResult<StressEntry> {
  if (!isStressScore(score)) {
    return { state, result: err('Stress score must be a whole number from 1 to 10.') };
  }
  const existing = state.entries.find((e) => e.id === entryId);
  if (!existing) {
    return { state, result: err('Stress entry not found.') };
  }
  if (!isStressScoreEditable(existing, now.getTime())) {
    return {
      state,
      result: err('Stress score can only be edited within 15 minutes of creation.'),
    };
  }

  const updated: StressEntry = { ...existing, score };
  return {
    state: {
      ...state,
      entries: state.entries.map((e) => (e.id === entryId ? updated : e)),
    },
    result: ok(updated),
  };
}

/** Deletes a stress entry at any time without time-window restrictions. */
export function deleteStressEntry(state: StressState, entryId: string): StressState {
  const nextEntries = state.entries.filter((e) => e.id !== entryId);
  return nextEntries.length === state.entries.length ? state : { ...state, entries: nextEntries };
}

/** Adds, edits, or clears a note on a stress entry at any time while keeping chronological metadata. */
export function saveStressNote(
  state: StressState,
  entryId: string,
  noteText: string,
  now: Date = new Date()
): StressStateResult<StressEntry> {
  const existing = state.entries.find((e) => e.id === entryId);
  if (!existing) {
    return { state, result: err('Stress entry not found.') };
  }
  if (Number.isNaN(now.getTime())) {
    return { state, result: err('Invalid note timestamp.') };
  }

  const trimmed = noteText.trim();
  if (trimmed.length > MAX_STRESS_NOTE_LENGTH) {
    return {
      state,
      result: err(`Stress note must be ${MAX_STRESS_NOTE_LENGTH} characters or fewer.`),
    };
  }
  const nowIso = now.toISOString();
  let updated: StressEntry;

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

/** Removes a stress entry's note at any time without modifying its score or entry timestamps. */
export function deleteStressNote(state: StressState, entryId: string): StressState {
  let changed = false;
  const entries = state.entries.map((entry) => {
    if (entry.id !== entryId || !entry.note) return entry;
    changed = true;
    const { note: _removed, ...rest } = entry;
    return rest;
  });
  return changed ? { ...state, entries } : state;
}

export function getStressEntriesForDate(
  state: StressState,
  domain: StressDomain,
  date: DateKey
): StressEntry[] {
  return state.entries
    .filter((entry) => entry.domain === domain && entry.date === date)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Extracts journal-ready chronological note records with stress domain, score, and timestamps. */
export function getChronologicalStressNotes(
  state: StressState,
  domain?: StressDomain
): StressJournalRecord[] {
  return state.entries
    .filter(
      (entry): entry is StressEntry & { note: StressNote } =>
        Boolean(entry.note) && (!domain || entry.domain === domain)
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((entry) => ({
      entryId: entry.id,
      entryCreatedAt: entry.createdAt,
      date: entry.date,
      domain: entry.domain,
      stressScore: entry.score,
      noteText: entry.note.text,
      noteCreatedAt: entry.note.createdAt,
      noteUpdatedAt: entry.note.updatedAt,
    }));
}

export function getDailyStressSummary(
  state: StressState,
  domain: StressDomain,
  date: DateKey
): DailyStressSummary {
  const entries = state.entries.filter((entry) => entry.domain === domain && entry.date === date);
  if (entries.length === 0) {
    return { date, domain, average: null, count: 0, level: 'empty' };
  }
  const sum = entries.reduce((acc, entry) => acc + entry.score, 0);
  const average = Math.round((sum / entries.length) * 10) / 10;
  const level: DailyStressSummary['level'] = average < 4.5 ? 'low' : average < 7.5 ? 'mid' : 'high';
  return { date, domain, average, count: entries.length, level };
}

export function getStressTrendDays(
  state: StressState,
  domain: StressDomain,
  today: DateKey,
  totalDays: number = STRESS_TREND_DAYS
): DailyStressSummary[] {
  return getDateRange(today, totalDays).map((date) => getDailyStressSummary(state, domain, date));
}

export function formatStressAverage(average: number): string {
  return average.toFixed(1);
}

export function describeStressDay(summary: DailyStressSummary): string {
  const label = formatDisplayDate(summary.date);
  const domainLabel = STRESS_DOMAIN_LABELS[summary.domain].toLowerCase();
  if (summary.average === null) {
    return `${label}: No ${domainLabel} check-ins`;
  }
  const unit = summary.count === 1 ? 'check-in' : 'check-ins';
  return `${label}: Avg ${domainLabel} ${formatStressAverage(summary.average)} / 10 (${summary.count} ${unit})`;
}
