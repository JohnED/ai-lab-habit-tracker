import {
  MAX_STRESS_NOTE_LENGTH,
  createEmptyStressState,
  isDateKey,
  isRecord,
  isStressDomain,
  isStressScore,
  isValidIsoTimestamp,
  type StressEntry,
  type StressNote,
  type StressState,
} from '../domain/habits';
import {
  STRESS_STORAGE_KEY,
  getDefaultStorage,
  readPreference,
  writePreference,
  type StorageLike,
} from './preferences';

export { STRESS_STORAGE_KEY };

function sanitizeNote(value: unknown, fallbackTimestamp: string): StressNote | undefined {
  if (!isRecord(value)) return undefined;
  const text =
    typeof value.text === 'string' ? value.text.trim().slice(0, MAX_STRESS_NOTE_LENGTH) : '';
  if (!text) return undefined;
  const createdAt = isValidIsoTimestamp(value.createdAt) ? value.createdAt : fallbackTimestamp;
  const updatedAt = isValidIsoTimestamp(value.updatedAt) ? value.updatedAt : createdAt;
  return { text, createdAt, updatedAt };
}

function sanitizeEntry(value: unknown): StressEntry | null {
  if (!isRecord(value)) return null;
  const { id, domain, score, createdAt, date, dayOfWeek, hourOfDay, note } = value;
  if (typeof id !== 'string' || !id.trim()) return null;
  if (!isStressDomain(domain)) return null;
  if (!isStressScore(score)) return null;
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
    domain,
    score,
    createdAt,
    date,
    dayOfWeek,
    hourOfDay,
    ...(sanitizedNote ? { note: sanitizedNote } : {}),
  };
}

/** Validates an unknown parsed payload, returning null if it is not a usable v1 stress state. */
export function parseStressState(raw: unknown): StressState | null {
  if (!isRecord(raw) || raw.version !== 1 || !Array.isArray(raw.entries)) {
    return null;
  }
  const seenIds = new Set<string>();
  const entries: StressEntry[] = [];
  for (const item of raw.entries) {
    const entry = sanitizeEntry(item);
    if (entry && !seenIds.has(entry.id)) {
      seenIds.add(entry.id);
      entries.push(entry);
    }
  }
  return { version: 1, entries };
}

export function loadStressState(storage: StorageLike | null = getDefaultStorage()): StressState {
  const text = readPreference(STRESS_STORAGE_KEY, storage);
  if (!text) return createEmptyStressState();
  try {
    return parseStressState(JSON.parse(text)) ?? createEmptyStressState();
  } catch {
    return createEmptyStressState();
  }
}

export function saveStressState(
  state: StressState,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  try {
    return writePreference(STRESS_STORAGE_KEY, JSON.stringify(state), storage);
  } catch {
    return false;
  }
}
