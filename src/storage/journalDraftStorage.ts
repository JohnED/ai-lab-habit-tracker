import {
  extractPlainText,
  isRecord,
  isValidIsoTimestamp,
  normalizeTemplateId,
  sanitizeJournalHtml,
} from '../domain/habits';
import {
  JOURNAL_DRAFT_STORAGE_KEY,
  getDefaultStorage,
  readPreference,
  removePreference,
  writePreference,
  type StorageLike,
} from './preferences';

export { JOURNAL_DRAFT_STORAGE_KEY };

export interface JournalNewEntryDraft {
  contentHtml: string;
  templateId: string | null;
  updatedAt: string;
}

export interface JournalEditDraft {
  contentHtml: string;
  /** Snapshot of the saved entry's updatedAt when editing began, for conflict detection. */
  baseUpdatedAt: string;
  updatedAt: string;
}

export interface JournalDraftState {
  version: 1;
  newEntry?: JournalNewEntryDraft;
  edits?: Record<string, JournalEditDraft>;
}

export function createEmptyJournalDraftState(): JournalDraftState {
  return { version: 1 };
}

export function countJournalDrafts(drafts: JournalDraftState): number {
  const newCount = drafts.newEntry ? 1 : 0;
  const editCount = drafts.edits ? Object.keys(drafts.edits).length : 0;
  return newCount + editCount;
}

export function hasAnyJournalDrafts(drafts: JournalDraftState): boolean {
  return countJournalDrafts(drafts) > 0;
}

function sanitizeNewEntryDraft(value: unknown): JournalNewEntryDraft | undefined {
  if (!isRecord(value)) return undefined;
  if (typeof value.contentHtml !== 'string') return undefined;
  if (!isValidIsoTimestamp(value.updatedAt)) return undefined;
  const sanitizedHtml = sanitizeJournalHtml(value.contentHtml);
  if (!extractPlainText(sanitizedHtml)) return undefined;
  const templateId =
    value.templateId === null || value.templateId === undefined
      ? null
      : typeof value.templateId === 'string'
        ? normalizeTemplateId(value.templateId)
        : null;
  return {
    contentHtml: sanitizedHtml,
    templateId,
    updatedAt: value.updatedAt,
  };
}

function sanitizeEditDraft(value: unknown): JournalEditDraft | undefined {
  if (!isRecord(value)) return undefined;
  if (typeof value.contentHtml !== 'string') return undefined;
  if (!isValidIsoTimestamp(value.baseUpdatedAt)) return undefined;
  if (!isValidIsoTimestamp(value.updatedAt)) return undefined;
  const sanitizedHtml = sanitizeJournalHtml(value.contentHtml);
  if (!extractPlainText(sanitizedHtml)) return undefined;
  return {
    contentHtml: sanitizedHtml,
    baseUpdatedAt: value.baseUpdatedAt,
    updatedAt: value.updatedAt,
  };
}

export function sanitizeJournalDraftState(raw: unknown): JournalDraftState {
  if (!isRecord(raw) || raw.version !== 1) {
    return createEmptyJournalDraftState();
  }
  const newEntry = sanitizeNewEntryDraft(raw.newEntry);
  const edits: Record<string, JournalEditDraft> = {};
  if (isRecord(raw.edits)) {
    for (const [entryId, value] of Object.entries(raw.edits)) {
      const trimmedId = entryId.trim();
      if (!trimmedId) continue;
      const sanitized = sanitizeEditDraft(value);
      if (sanitized) {
        edits[trimmedId] = sanitized;
      }
    }
  }
  const hasEdits = Object.keys(edits).length > 0;
  return {
    version: 1,
    ...(newEntry ? { newEntry } : {}),
    ...(hasEdits ? { edits } : {}),
  };
}

export function loadJournalDrafts(
  storage: StorageLike | null = getDefaultStorage()
): JournalDraftState {
  const raw = readPreference(JOURNAL_DRAFT_STORAGE_KEY, storage);
  if (!raw) return createEmptyJournalDraftState();
  try {
    return sanitizeJournalDraftState(JSON.parse(raw));
  } catch {
    return createEmptyJournalDraftState();
  }
}

export function clearJournalDrafts(storage: StorageLike | null = getDefaultStorage()): boolean {
  return removePreference(JOURNAL_DRAFT_STORAGE_KEY, storage);
}

export function saveJournalDrafts(
  drafts: JournalDraftState,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  const normalized = sanitizeJournalDraftState(drafts);
  if (!hasAnyJournalDrafts(normalized)) {
    return clearJournalDrafts(storage);
  }
  try {
    return writePreference(JOURNAL_DRAFT_STORAGE_KEY, JSON.stringify(normalized), storage);
  } catch {
    return false;
  }
}
