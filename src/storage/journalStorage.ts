import {
  createEmptyJournalState,
  extractPlainText,
  formatLocalDate,
  isDateKey,
  normalizeTemplateId,
  sanitizeJournalHtml,
  type JournalEntry,
  type JournalState,
} from '../domain/habits';
import {
  JOURNAL_STORAGE_KEY,
  getDefaultStorage,
  readPreference,
  writePreference,
  type StorageLike,
} from './preferences';

export { JOURNAL_STORAGE_KEY };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && !Number.isNaN(Date.parse(value));
}

function sanitizeEntry(value: unknown): JournalEntry | null {
  if (!isRecord(value)) return null;
  const { id, contentHtml, createdAt, updatedAt, date, templateId } = value;
  if (typeof id !== 'string' || !id.trim()) return null;
  if (typeof contentHtml !== 'string') return null;

  const sanitizedHtml = sanitizeJournalHtml(contentHtml);
  const plainText = extractPlainText(sanitizedHtml);
  if (!plainText) return null;

  if (!isValidIsoTimestamp(createdAt)) return null;
  const resolvedUpdatedAt = isValidIsoTimestamp(updatedAt) ? updatedAt : createdAt;
  const resolvedDate = isDateKey(date) ? date : formatLocalDate(new Date(Date.parse(createdAt)));
  const resolvedTemplateId =
    templateId === null || templateId === undefined
      ? null
      : typeof templateId === 'string'
        ? normalizeTemplateId(templateId)
        : null;

  return {
    id: id.trim(),
    contentHtml: sanitizedHtml,
    plainText,
    createdAt,
    updatedAt: resolvedUpdatedAt,
    date: resolvedDate,
    templateId: resolvedTemplateId,
  };
}

export function loadJournalState(storage: StorageLike | null = getDefaultStorage()): JournalState {
  const raw = readPreference(JOURNAL_STORAGE_KEY, storage);
  if (!raw) return createEmptyJournalState();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || !Array.isArray(parsed.entries)) {
      return createEmptyJournalState();
    }
    const seen = new Set<string>();
    const entries: JournalEntry[] = [];
    for (const item of parsed.entries) {
      const sanitized = sanitizeEntry(item);
      if (sanitized && !seen.has(sanitized.id)) {
        seen.add(sanitized.id);
        entries.push(sanitized);
      }
    }
    return { version: 1, entries };
  } catch {
    return createEmptyJournalState();
  }
}

export function saveJournalState(
  state: JournalState,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  return writePreference(JOURNAL_STORAGE_KEY, JSON.stringify(state), storage);
}
