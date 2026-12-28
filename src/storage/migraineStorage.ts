import {
  MAX_MIGRAINE_NOTE_LENGTH,
  createEmptyMigraineState,
  isDateKey,
  isMigraineStatus,
  isPainScore,
  isRecord,
  isTimeKey,
  isValidIsoTimestamp,
  migrateMigraineStateToV2,
  type MigraineEntry,
  type MigraineState,
} from '../domain/habits';
import {
  MIGRAINE_STORAGE_KEY,
  getDefaultStorage,
  readPreference,
  writePreference,
  type StorageLike,
} from './preferences';

export { MIGRAINE_STORAGE_KEY };

function sanitizeEntry(value: unknown): MigraineEntry | null {
  if (!isRecord(value)) return null;
  const {
    id,
    date,
    createdAt,
    updatedAt,
    status,
    painScore,
    startTime,
    endDate,
    endTime,
    note,
    endNote,
  } = value;

  if (typeof id !== 'string' || !id.trim()) return null;
  if (!isDateKey(date)) return null;
  if (!isValidIsoTimestamp(createdAt)) return null;
  const resolvedUpdatedAt = isValidIsoTimestamp(updatedAt) ? updatedAt : createdAt;
  if (!isMigraineStatus(status)) return null;

  const trimmedNote =
    typeof note === 'string' ? note.trim().slice(0, MAX_MIGRAINE_NOTE_LENGTH) : '';

  if (status === 'no') {
    return {
      id: id.trim(),
      date,
      createdAt,
      updatedAt: resolvedUpdatedAt,
      status: 'no',
      ...(trimmedNote ? { note: trimmedNote } : {}),
    };
  }

  if (status === 'cusp' && !trimmedNote) {
    return null;
  }

  if (status === 'yes' && !isPainScore(painScore)) {
    return null;
  }

  if (!isTimeKey(startTime)) {
    return null;
  }

  let resolvedEndDate: string | undefined;
  let resolvedEndTime: string | undefined;
  if (endTime !== undefined && endTime !== null && endTime !== '') {
    if (!isTimeKey(endTime)) return null;
    const candidateEndDate = isDateKey(endDate) ? endDate : date;
    if (candidateEndDate < date || (candidateEndDate === date && endTime < startTime)) {
      return null;
    }
    resolvedEndDate = candidateEndDate;
    resolvedEndTime = endTime;
  }

  const trimmedEndNote =
    typeof endNote === 'string' ? endNote.trim().slice(0, MAX_MIGRAINE_NOTE_LENGTH) : '';

  return {
    id: id.trim(),
    date,
    createdAt,
    updatedAt: resolvedUpdatedAt,
    status,
    ...(status === 'yes' && isPainScore(painScore) ? { painScore } : {}),
    startTime,
    ...(resolvedEndDate && resolvedEndTime
      ? {
          endDate: resolvedEndDate,
          endTime: resolvedEndTime,
          ...(trimmedEndNote ? { endNote: trimmedEndNote } : {}),
        }
      : {}),
    ...(trimmedNote ? { note: trimmedNote } : {}),
  };
}

/**
 * Validates an unknown parsed payload (`version: 1` or `version: 2`), migrating legacy
 * Sumatriptan-only v1 records deterministically and idempotently to v2.
 */
export function parseMigraineState(raw: unknown): MigraineState | null {
  if (!isRecord(raw) || (raw.version !== 1 && raw.version !== 2) || !Array.isArray(raw.entries)) {
    return null;
  }
  const seenIds = new Set<string>();
  const entries: MigraineEntry[] = [];
  for (const item of raw.entries) {
    const entry = sanitizeEntry(item);
    if (entry && !seenIds.has(entry.id)) {
      seenIds.add(entry.id);
      entries.push(entry);
    }
  }
  return migrateMigraineStateToV2(raw, entries);
}

export function loadMigraineState(
  storage: StorageLike | null = getDefaultStorage()
): MigraineState {
  const text = readPreference(MIGRAINE_STORAGE_KEY, storage);
  if (!text) return createEmptyMigraineState();
  try {
    return parseMigraineState(JSON.parse(text)) ?? createEmptyMigraineState();
  } catch {
    return createEmptyMigraineState();
  }
}

export function saveMigraineState(
  state: MigraineState,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  try {
    return writePreference(MIGRAINE_STORAGE_KEY, JSON.stringify(state), storage);
  } catch {
    return false;
  }
}
