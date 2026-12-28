import { formatLocalDate, isDateKey, parseLocalDate } from './dates';
import { type MigraineState } from './migraine';
import { isTimeKey } from './painMedications';
import { getMoodDefinition, type MoodState } from './mood';
import { getStressDefinition, type StressState } from './stress';
import { err, ok, type DateKey, type Result } from './types';

export type JournalCategoryFilter =
  'all' | 'journal' | 'mood' | 'work-stress' | 'home-stress' | 'migraines';

export type JournalSourceCategory = Exclude<JournalCategoryFilter, 'all'>;

export interface JournalFilterTab {
  readonly id: JournalCategoryFilter;
  readonly label: string;
}

export const JOURNAL_FILTER_TABS: readonly JournalFilterTab[] = [
  { id: 'all', label: 'All' },
  { id: 'journal', label: 'Journal' },
  { id: 'mood', label: 'Mood' },
  { id: 'work-stress', label: 'Work Stress' },
  { id: 'home-stress', label: 'Home Stress' },
  { id: 'migraines', label: 'Migraines' },
] as const;

export interface JournalTemplateOption {
  readonly id: string | null;
  readonly label: string;
  readonly description: string;
}

export const JOURNAL_TEMPLATES: readonly JournalTemplateOption[] = [
  {
    id: null,
    label: 'Freeform (Blank)',
    description: 'Start with a blank journal entry.',
  },
] as const;

export const MAX_JOURNAL_HTML_LENGTH = 100_000;
export const MAX_JOURNAL_PLAIN_TEXT_LENGTH = 50_000;
export const MAX_JOURNAL_TEMPLATE_ID_LENGTH = 128;

export interface JournalEntry {
  readonly id: string;
  /** Sanitized HTML restricted to safe allowlisted formatting tags. */
  contentHtml: string;
  /** Plain-text representation derived from contentHtml. */
  plainText: string;
  /** Exact local write-time ISO-8601 timestamp (independent of selected calendar day). */
  readonly createdAt: string;
  /** ISO-8601 timestamp updated on edits. */
  updatedAt: string;
  /** Local YYYY-MM-DD date key derived from createdAt. */
  readonly date: DateKey;
  /** Extensible template identifier; null for default blank/freeform entries. */
  templateId: string | null;
}

export interface JournalState {
  version: 1;
  entries: JournalEntry[];
}

export interface JournalStateResult<T = void> {
  state: JournalState;
  result: Result<T>;
}

export interface UnifiedJournalItem {
  id: string;
  source: JournalSourceCategory;
  sourceLabel: string;
  date: DateKey;
  /** Normalized ISO-8601 timestamp used for display and sorting. */
  timestamp: string;
  /** Optional updated timestamp for edited standalone journal entries. */
  updatedAt?: string;
  sortTimestampMs: number;
  /** Sanitized HTML for standalone journal entries. */
  contentHtml?: string;
  /** Plain-text content for tracker notes and accessibility. */
  plainText: string;
  /** Optional context label (e.g., mood score, stress score, migraine status). */
  metaLabel?: string;
  /** Present when source === 'journal' so UI can edit/delete standalone entries. */
  journalEntryId?: string;
  templateId?: string | null;
}

export function createEmptyJournalState(): JournalState {
  return { version: 1, entries: [] };
}

function generateJournalId(now: Date): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2, 10);
  return `journal-${now.getTime()}-${random}`;
}

const DROP_BLOCK_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'template',
  'noscript',
  'title',
  'textarea',
  'xmp',
  'noembed',
  'noframes',
  'frame',
  'frameset',
]);

const TAG_NORMALIZATION: Record<string, string> = {
  strong: 'strong',
  b: 'strong',
  em: 'em',
  i: 'em',
  u: 'u',
  ol: 'ol',
  ul: 'ul',
  li: 'li',
  p: 'p',
  div: 'p',
  br: 'br',
};

const VOID_TAGS = new Set(['br']);

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function appendSanitizedNodes(source: Node, target: Node, outDoc: Document): void {
  for (const child of Array.from(source.childNodes)) {
    if (child.nodeType === 3) {
      target.appendChild(outDoc.createTextNode(child.nodeValue ?? ''));
      continue;
    }
    if (child.nodeType !== 1) {
      // Drop comments, processing instructions, doctypes, and non-element nodes.
      continue;
    }

    const element = child as Element;
    const rawTag = element.tagName.toLowerCase();
    if (DROP_BLOCK_TAGS.has(rawTag)) {
      continue;
    }

    const normalized = TAG_NORMALIZATION[rawTag];
    if (!normalized) {
      appendSanitizedNodes(element, target, outDoc);
      continue;
    }

    const safeEl = outDoc.createElement(normalized);
    if (!VOID_TAGS.has(normalized)) {
      appendSanitizedNodes(element, safeEl, outDoc);
    }
    target.appendChild(safeEl);
  }
}

/**
 * Sanitizes journal HTML to a strict safe-tag allowlist with zero attributes.
 * Parses markup via an inert HTML document (DOMParser), drops dangerous element subtrees,
 * comments, and non-element nodes, unwraps unknown tags, normalizes <b>/<i>/<div>, and
 * reconstructs only allowlisted DOM nodes using textContent/createElement to prevent
 * regex reconstruction and attribute-smuggling XSS bypasses.
 */
export function sanitizeJournalHtml(rawHtml: string): string {
  if (typeof rawHtml !== 'string' || !rawHtml) return '';

  if (typeof DOMParser === 'undefined' || typeof document === 'undefined') {
    return escapeHtmlText(rawHtml).trim();
  }

  const parsed = new DOMParser().parseFromString(rawHtml, 'text/html');
  const outDoc = document.implementation.createHTMLDocument('');
  const container = outDoc.createElement('div');
  appendSanitizedNodes(parsed.body, container, outDoc);
  return container.innerHTML.trim();
}

export function extractPlainText(html: string): string {
  if (typeof html !== 'string' || !html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|ol|ul|div)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function normalizeTemplateId(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed.slice(0, MAX_JOURNAL_TEMPLATE_ID_LENGTH) : null;
}

export interface JournalEntryInput {
  contentHtml: string;
  templateId?: string | null;
  id?: string;
}

export function addJournalEntry(
  state: JournalState,
  input: JournalEntryInput,
  now: Date = new Date()
): JournalStateResult<JournalEntry> {
  if (
    typeof input.templateId === 'string' &&
    input.templateId.trim().length > MAX_JOURNAL_TEMPLATE_ID_LENGTH
  ) {
    return {
      state,
      result: err(
        `Journal template ID must be ${MAX_JOURNAL_TEMPLATE_ID_LENGTH} characters or fewer.`
      ),
    };
  }
  const sanitized = sanitizeJournalHtml(input.contentHtml);
  const plainText = extractPlainText(sanitized);
  if (!plainText) {
    return { state, result: err('Journal entry cannot be empty.') };
  }
  if (
    sanitized.length > MAX_JOURNAL_HTML_LENGTH ||
    plainText.length > MAX_JOURNAL_PLAIN_TEXT_LENGTH
  ) {
    return {
      state,
      result: err(
        `Journal entry exceeds maximum length (${MAX_JOURNAL_PLAIN_TEXT_LENGTH} characters).`
      ),
    };
  }

  if (Number.isNaN(now.getTime())) {
    return { state, result: err('Invalid journal timestamp.') };
  }
  const timestamp = now.toISOString();
  const entry: JournalEntry = {
    id: input.id?.trim() || generateJournalId(now),
    contentHtml: sanitized,
    plainText,
    createdAt: timestamp,
    updatedAt: timestamp,
    date: formatLocalDate(now),
    templateId: normalizeTemplateId(input.templateId),
  };

  return {
    state: {
      ...state,
      entries: [entry, ...state.entries],
    },
    result: ok(entry),
  };
}

export function updateJournalEntry(
  state: JournalState,
  entryId: string,
  input: { contentHtml: string; templateId?: string | null },
  now: Date = new Date()
): JournalStateResult<JournalEntry> {
  const existing = state.entries.find((e) => e.id === entryId);
  if (!existing) {
    return { state, result: err('Journal entry not found.') };
  }

  if (
    typeof input.templateId === 'string' &&
    input.templateId.trim().length > MAX_JOURNAL_TEMPLATE_ID_LENGTH
  ) {
    return {
      state,
      result: err(
        `Journal template ID must be ${MAX_JOURNAL_TEMPLATE_ID_LENGTH} characters or fewer.`
      ),
    };
  }

  const sanitized = sanitizeJournalHtml(input.contentHtml);
  const plainText = extractPlainText(sanitized);
  if (!plainText) {
    return { state, result: err('Journal entry cannot be empty.') };
  }
  if (
    sanitized.length > MAX_JOURNAL_HTML_LENGTH ||
    plainText.length > MAX_JOURNAL_PLAIN_TEXT_LENGTH
  ) {
    return {
      state,
      result: err(
        `Journal entry exceeds maximum length (${MAX_JOURNAL_PLAIN_TEXT_LENGTH} characters).`
      ),
    };
  }

  if (Number.isNaN(now.getTime())) {
    return { state, result: err('Invalid journal timestamp.') };
  }
  const updated: JournalEntry = {
    ...existing,
    contentHtml: sanitized,
    plainText,
    updatedAt: now.toISOString(),
    templateId:
      input.templateId !== undefined ? normalizeTemplateId(input.templateId) : existing.templateId,
  };

  return {
    state: {
      ...state,
      entries: state.entries.map((e) => (e.id === entryId ? updated : e)),
    },
    result: ok(updated),
  };
}

export function deleteJournalEntry(state: JournalState, entryId: string): JournalStateResult {
  if (!state.entries.some((e) => e.id === entryId)) {
    return { state, result: err('Journal entry not found.') };
  }
  return {
    state: {
      ...state,
      entries: state.entries.filter((e) => e.id !== entryId),
    },
    result: ok(undefined),
  };
}

function isValidIso(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && !Number.isNaN(Date.parse(value));
}

function localDateTimeToIso(dateKey: DateKey, timeKey?: string): string {
  const base = parseLocalDate(dateKey);
  if (timeKey && isTimeKey(timeKey)) {
    const [h, m] = timeKey.split(':').map(Number);
    base.setHours(h, m, 0, 0);
  } else {
    base.setHours(0, 0, 0, 0);
  }
  return base.toISOString();
}

function resolveNormalizedTimestamp(
  primaryIso: unknown,
  fallbackIso: unknown,
  dateKey: DateKey
): { timestamp: string; sortTimestampMs: number; date: DateKey } {
  const timestamp = isValidIso(primaryIso)
    ? primaryIso
    : isValidIso(fallbackIso)
      ? fallbackIso
      : localDateTimeToIso(dateKey);
  const parsedMs = Date.parse(timestamp);
  const resolvedDate = isDateKey(dateKey) ? dateKey : formatLocalDate(new Date(parsedMs));
  return { timestamp, sortTimestampMs: parsedMs, date: resolvedDate };
}

export interface UnifiedJournalFeedInput {
  journalState: JournalState;
  moodState: MoodState;
  stressState: StressState;
  migraineState: MigraineState;
  filter?: JournalCategoryFilter;
}

export function buildUnifiedJournalFeed(input: UnifiedJournalFeedInput): UnifiedJournalItem[] {
  const { journalState, moodState, stressState, migraineState, filter = 'all' } = input;
  const items: UnifiedJournalItem[] = [];

  if (filter === 'all' || filter === 'journal') {
    for (const entry of journalState.entries) {
      const { timestamp, sortTimestampMs, date } = resolveNormalizedTimestamp(
        entry.createdAt,
        entry.updatedAt,
        entry.date
      );
      items.push({
        id: `journal:${entry.id}`,
        source: 'journal',
        sourceLabel: 'Journal',
        date,
        timestamp,
        updatedAt: entry.updatedAt !== entry.createdAt ? entry.updatedAt : undefined,
        sortTimestampMs,
        contentHtml: sanitizeJournalHtml(entry.contentHtml),
        plainText: entry.plainText || extractPlainText(entry.contentHtml),
        journalEntryId: entry.id,
        templateId: entry.templateId,
      });
    }
  }

  if (filter === 'all' || filter === 'mood') {
    for (const entry of moodState.entries) {
      const text = entry.note?.text?.trim();
      if (!text) continue;
      const { timestamp, sortTimestampMs, date } = resolveNormalizedTimestamp(
        entry.note?.createdAt,
        entry.createdAt,
        entry.date
      );
      const def = getMoodDefinition(entry.score);
      items.push({
        id: `mood:${entry.id}`,
        source: 'mood',
        sourceLabel: 'Mood',
        date,
        timestamp,
        sortTimestampMs,
        plainText: text,
        metaLabel: `${def.emoji} ${entry.score}/10 · ${def.label}`,
      });
    }
  }

  if (filter === 'all' || filter === 'work-stress' || filter === 'home-stress') {
    for (const entry of stressState.entries) {
      const source: JournalSourceCategory = entry.domain === 'work' ? 'work-stress' : 'home-stress';
      if (filter !== 'all' && filter !== source) continue;
      const text = entry.note?.text?.trim();
      if (!text) continue;
      const { timestamp, sortTimestampMs, date } = resolveNormalizedTimestamp(
        entry.note?.createdAt,
        entry.createdAt,
        entry.date
      );
      const def = getStressDefinition(entry.score);
      items.push({
        id: `${source}:${entry.id}`,
        source,
        sourceLabel: entry.domain === 'work' ? 'Work Stress' : 'Home Stress',
        date,
        timestamp,
        sortTimestampMs,
        plainText: text,
        metaLabel: `${def.emoji} ${entry.score}/10 · ${def.label}`,
      });
    }
  }

  if (filter === 'all' || filter === 'migraines') {
    for (const entry of migraineState.entries) {
      const statusLabel =
        entry.status === 'yes'
          ? `Yes (${entry.painScore ?? '?'}/10)`
          : entry.status === 'cusp'
            ? 'Cusp'
            : 'No';

      const onsetText = entry.note?.trim();
      if (onsetText) {
        const onsetIso =
          entry.startTime && isTimeKey(entry.startTime)
            ? localDateTimeToIso(entry.date, entry.startTime)
            : entry.createdAt;
        const { timestamp, sortTimestampMs, date } = resolveNormalizedTimestamp(
          onsetIso,
          entry.createdAt,
          entry.date
        );
        items.push({
          id: `migraine-onset:${entry.id}`,
          source: 'migraines',
          sourceLabel: 'Migraines',
          date,
          timestamp,
          sortTimestampMs,
          plainText: onsetText,
          metaLabel: `${statusLabel} · Onset note`,
        });
      }

      const endText = entry.endNote?.trim();
      if (endText) {
        const endDateKey = entry.endDate && isDateKey(entry.endDate) ? entry.endDate : entry.date;
        const endIso =
          entry.endTime && isTimeKey(entry.endTime)
            ? localDateTimeToIso(endDateKey, entry.endTime)
            : entry.updatedAt;
        const { timestamp, sortTimestampMs, date } = resolveNormalizedTimestamp(
          endIso,
          entry.createdAt,
          endDateKey
        );
        items.push({
          id: `migraine-end:${entry.id}`,
          source: 'migraines',
          sourceLabel: 'Migraines',
          date,
          timestamp,
          sortTimestampMs,
          plainText: endText,
          metaLabel: `${statusLabel} · End note`,
        });
      }
    }
  }

  return items.sort((a, b) => {
    if (b.sortTimestampMs !== a.sortTimestampMs) {
      return b.sortTimestampMs - a.sortTimestampMs;
    }
    return b.id.localeCompare(a.id);
  });
}

export function formatJournalTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return '';
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}
