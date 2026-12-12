import {
  createEmptyMigraineState,
  isDateKey,
  isMigraineStatus,
  isPainScore,
  isSumatriptanDoseMg,
  isTimeKey,
  type MigraineEntry,
  type MigraineState,
  type SumatriptanEntry,
} from '../domain/habits';
import {
  MIGRAINE_STORAGE_KEY,
  getDefaultStorage,
  readPreference,
  writePreference,
  type StorageLike,
} from './preferences';

export { MIGRAINE_STORAGE_KEY };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && !Number.isNaN(Date.parse(value));
}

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

  const trimmedNote = typeof note === 'string' ? note.trim() : '';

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

  const trimmedEndNote = typeof endNote === 'string' ? endNote.trim() : '';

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

function sanitizeMedication(value: unknown): SumatriptanEntry | null {
  if (!isRecord(value)) return null;
  const { id, date, time, doseMg, createdAt, updatedAt } = value;
  if (typeof id !== 'string' || !id.trim()) return null;
  if (!isDateKey(date)) return null;
  if (!isTimeKey(time)) return null;
  if (!isSumatriptanDoseMg(doseMg)) return null;
  if (!isValidIsoTimestamp(createdAt)) return null;
  const resolvedUpdatedAt = isValidIsoTimestamp(updatedAt) ? updatedAt : createdAt;

  return {
    id: id.trim(),
    date,
    time,
    doseMg,
    createdAt,
    updatedAt: resolvedUpdatedAt,
  };
}

/** Validates an unknown parsed payload, returning null if it is not a usable v1 migraine state. */
export function parseMigraineState(raw: unknown): MigraineState | null {
  if (!isRecord(raw) || raw.version !== 1 || !Array.isArray(raw.entries)) {
    return null;
  }
  const entries = raw.entries.map(sanitizeEntry).filter((e): e is MigraineEntry => e !== null);
  const medications = Array.isArray(raw.medications)
    ? raw.medications.map(sanitizeMedication).filter((m): m is SumatriptanEntry => m !== null)
    : [];
  return { version: 1, entries, medications };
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
