import {
  MAX_MOOD_NOTE_LENGTH,
  createEmptyMoodState,
  isDateKey,
  isMoodScore,
  isRecord,
  isValidIsoTimestamp,
  type MoodEntry,
  type MoodNote,
  type MoodState,
} from '../domain/habits';
import {
  MOOD_STORAGE_KEY,
  getDefaultStorage,
  readPreference,
  writePreference,
  type StorageLike,
} from './preferences';

export { MOOD_STORAGE_KEY };

function sanitizeNote(value: unknown, fallbackTimestamp: string): MoodNote | undefined {
  if (!isRecord(value)) return undefined;
  const text =
    typeof value.text === 'string' ? value.text.trim().slice(0, MAX_MOOD_NOTE_LENGTH) : '';
  if (!text) return undefined;
  const createdAt = isValidIsoTimestamp(value.createdAt) ? value.createdAt : fallbackTimestamp;
  const updatedAt = isValidIsoTimestamp(value.updatedAt) ? value.updatedAt : createdAt;
  return { text, createdAt, updatedAt };
}

function sanitizeEntry(value: unknown): MoodEntry | null {
  if (!isRecord(value)) return null;
  const { id, score, createdAt, date, dayOfWeek, hourOfDay, note } = value;
  if (typeof id !== 'string' || !id.trim()) return null;
  if (!isMoodScore(score)) return null;
  if (!isValidIsoTimestamp(createdAt)) return null;
  if (!isDateKey(date)) return null;
  if (
    typeof dayOfWeek !== 'number' ||
    !Number.isInteger(dayOfWeek) ||
    dayOfWeek < 0 ||
    dayOfWeek > 6
  ) {
    return null;
  }
  if (
    typeof hourOfDay !== 'number' ||
    !Number.isInteger(hourOfDay) ||
    hourOfDay < 0 ||
    hourOfDay > 23
  ) {
    return null;
  }

  const sanitizedNote = sanitizeNote(note, createdAt);
  return {
    id: id.trim(),
    score,
    createdAt,
    date,
    dayOfWeek,
    hourOfDay,
    ...(sanitizedNote ? { note: sanitizedNote } : {}),
  };
}

/** Validates an unknown parsed payload, returning null if it is not a usable v1 mood state. */
export function parseMoodState(raw: unknown): MoodState | null {
  if (!isRecord(raw) || raw.version !== 1 || !Array.isArray(raw.entries)) {
    return null;
  }
  const seenIds = new Set<string>();
  const entries: MoodEntry[] = [];
  for (const item of raw.entries) {
    const entry = sanitizeEntry(item);
    if (entry && !seenIds.has(entry.id)) {
      seenIds.add(entry.id);
      entries.push(entry);
    }
  }
  return { version: 1, entries };
}

export function loadMoodState(storage: StorageLike | null = getDefaultStorage()): MoodState {
  const text = readPreference(MOOD_STORAGE_KEY, storage);
  if (!text) return createEmptyMoodState();
  try {
    return parseMoodState(JSON.parse(text)) ?? createEmptyMoodState();
  } catch {
    return createEmptyMoodState();
  }
}

export function saveMoodState(
  state: MoodState,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  try {
    return writePreference(MOOD_STORAGE_KEY, JSON.stringify(state), storage);
  } catch {
    return false;
  }
}
