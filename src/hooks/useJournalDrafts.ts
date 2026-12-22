import { useEffect, useMemo, useRef, useState } from 'react';
import { extractPlainText, normalizeTemplateId, sanitizeJournalHtml } from '../domain/habits';
import {
  clearJournalDrafts,
  countJournalDrafts,
  createEmptyJournalDraftState,
  hasAnyJournalDrafts,
  loadJournalDrafts,
  saveJournalDrafts,
  type JournalDraftState,
  type JournalEditDraft,
} from '../storage/journalDraftStorage';
import type { StorageLike } from '../storage/preferences';

export const JOURNAL_DRAFT_DEBOUNCE_MS = 400;

interface PendingNewDraft {
  contentHtml: string;
  templateId: string | null;
}

interface PendingEditDraft {
  contentHtml: string;
  baseUpdatedAt: string;
}

export interface JournalDraftActions {
  saveNewDraft: (contentHtml: string, templateId: string | null, immediate?: boolean) => void;
  updateNewDraftTemplate: (templateId: string | null) => void;
  clearNewDraft: () => void;
  saveEditDraft: (
    entryId: string,
    contentHtml: string,
    baseUpdatedAt: string,
    immediate?: boolean
  ) => void;
  clearEditDraft: (entryId: string) => void;
  clearAllDrafts: () => void;
  flushPendingDrafts: () => void;
}

export function useJournalDrafts(storage?: StorageLike | null): {
  drafts: JournalDraftState;
  hasUnsavedDrafts: boolean;
  unsavedDraftCount: number;
  storageError: boolean;
} & JournalDraftActions {
  const [drafts, setDrafts] = useState<JournalDraftState>(() => loadJournalDrafts(storage));
  const [storageError, setStorageError] = useState(false);

  const draftsRef = useRef<JournalDraftState>(drafts);
  const storageRef = useRef<StorageLike | null | undefined>(storage);
  const newTimerRef = useRef<number | null>(null);
  const editTimersRef = useRef<Map<string, number>>(new Map());
  const pendingNewRef = useRef<PendingNewDraft | null>(null);
  const pendingEditsRef = useRef<Map<string, PendingEditDraft>>(new Map());
  const unmountedRef = useRef(false);

  useEffect(() => {
    draftsRef.current = drafts;
  }, [drafts]);

  useEffect(() => {
    storageRef.current = storage;
  }, [storage]);

  const applyPendingToState = (base: JournalDraftState): JournalDraftState | null => {
    let changed = false;
    const nowIso = new Date().toISOString();
    let nextNew = base.newEntry;

    if (pendingNewRef.current) {
      const sanitized = sanitizeJournalHtml(pendingNewRef.current.contentHtml);
      const templateId = normalizeTemplateId(pendingNewRef.current.templateId);
      pendingNewRef.current = null;
      if (extractPlainText(sanitized)) {
        nextNew = { contentHtml: sanitized, templateId, updatedAt: nowIso };
        changed = true;
      } else if (nextNew) {
        nextNew = undefined;
        changed = true;
      }
    }

    let nextEdits: Record<string, JournalEditDraft> | undefined = base.edits
      ? { ...base.edits }
      : undefined;

    if (pendingEditsRef.current.size > 0) {
      for (const [entryId, pending] of pendingEditsRef.current.entries()) {
        const sanitized = sanitizeJournalHtml(pending.contentHtml);
        if (extractPlainText(sanitized)) {
          if (!nextEdits) nextEdits = {};
          nextEdits[entryId] = {
            contentHtml: sanitized,
            baseUpdatedAt: pending.baseUpdatedAt,
            updatedAt: nowIso,
          };
          changed = true;
        } else if (nextEdits && entryId in nextEdits) {
          delete nextEdits[entryId];
          changed = true;
        }
      }
      pendingEditsRef.current.clear();
    }

    if (!changed) return null;
    const hasEdits = Boolean(nextEdits && Object.keys(nextEdits).length > 0);
    return {
      version: 1,
      ...(nextNew ? { newEntry: nextNew } : {}),
      ...(hasEdits ? { edits: nextEdits } : {}),
    };
  };

  const actions = useMemo<JournalDraftActions>(() => {
    const clearNewTimer = () => {
      if (newTimerRef.current !== null) {
        window.clearTimeout(newTimerRef.current);
        newTimerRef.current = null;
      }
    };

    const clearEditTimer = (entryId: string) => {
      const timer = editTimersRef.current.get(entryId);
      if (timer !== undefined) {
        window.clearTimeout(timer);
        editTimersRef.current.delete(entryId);
      }
    };

    const commit = (next: JournalDraftState) => {
      draftsRef.current = next;
      const saved = saveJournalDrafts(next, storageRef.current);
      if (!unmountedRef.current) {
        setDrafts(next);
        setStorageError(!saved);
      }
    };

    const flushPendingDrafts = () => {
      clearNewTimer();
      for (const timer of editTimersRef.current.values()) {
        window.clearTimeout(timer);
      }
      editTimersRef.current.clear();

      const next = applyPendingToState(draftsRef.current);
      if (next) {
        commit(next);
      }
    };

    const clearNewDraft = () => {
      clearNewTimer();
      pendingNewRef.current = null;
      if (!draftsRef.current.newEntry) return;
      const { newEntry: _removed, ...rest } = draftsRef.current;
      commit({ ...rest, version: 1 });
    };

    const clearEditDraft = (entryId: string) => {
      clearEditTimer(entryId);
      pendingEditsRef.current.delete(entryId);
      const currentEdits = draftsRef.current.edits;
      if (!currentEdits || !(entryId in currentEdits)) return;
      const nextEdits = { ...currentEdits };
      delete nextEdits[entryId];
      const { edits: _removed, ...rest } = draftsRef.current;
      commit({
        ...rest,
        version: 1,
        ...(Object.keys(nextEdits).length > 0 ? { edits: nextEdits } : {}),
      });
    };

    const saveNewDraft = (contentHtml: string, templateId: string | null, immediate = false) => {
      const sanitized = sanitizeJournalHtml(contentHtml);
      if (!extractPlainText(sanitized)) {
        clearNewDraft();
        return;
      }

      pendingNewRef.current = {
        contentHtml: sanitized,
        templateId: normalizeTemplateId(templateId),
      };
      clearNewTimer();

      if (immediate) {
        flushPendingDrafts();
        return;
      }
      newTimerRef.current = window.setTimeout(() => {
        newTimerRef.current = null;
        const next = applyPendingToState(draftsRef.current);
        if (next) {
          commit(next);
        }
      }, JOURNAL_DRAFT_DEBOUNCE_MS);
    };

    const updateNewDraftTemplate = (templateId: string | null) => {
      const normalized = normalizeTemplateId(templateId);
      if (pendingNewRef.current) {
        pendingNewRef.current = { ...pendingNewRef.current, templateId: normalized };
      }
      const existing = draftsRef.current.newEntry;
      if (!existing || existing.templateId === normalized) return;
      commit({
        ...draftsRef.current,
        version: 1,
        newEntry: {
          ...existing,
          templateId: normalized,
          updatedAt: new Date().toISOString(),
        },
      });
    };

    const saveEditDraft = (
      entryId: string,
      contentHtml: string,
      baseUpdatedAt: string,
      immediate = false
    ) => {
      const sanitized = sanitizeJournalHtml(contentHtml);
      if (!extractPlainText(sanitized)) {
        clearEditDraft(entryId);
        return;
      }

      pendingEditsRef.current.set(entryId, { contentHtml: sanitized, baseUpdatedAt });
      clearEditTimer(entryId);

      if (immediate) {
        flushPendingDrafts();
        return;
      }
      const timer = window.setTimeout(() => {
        editTimersRef.current.delete(entryId);
        const pending = pendingEditsRef.current.get(entryId);
        if (!pending) return;
        pendingEditsRef.current.delete(entryId);
        const nowIso = new Date().toISOString();
        const nextEdits: Record<string, JournalEditDraft> = {
          ...(draftsRef.current.edits ?? {}),
          [entryId]: {
            contentHtml: sanitizeJournalHtml(pending.contentHtml),
            baseUpdatedAt: pending.baseUpdatedAt,
            updatedAt: nowIso,
          },
        };
        commit({
          ...draftsRef.current,
          version: 1,
          edits: nextEdits,
        });
      }, JOURNAL_DRAFT_DEBOUNCE_MS);
      editTimersRef.current.set(entryId, timer);
    };

    const clearAllDrafts = () => {
      clearNewTimer();
      for (const timer of editTimersRef.current.values()) {
        window.clearTimeout(timer);
      }
      editTimersRef.current.clear();
      pendingNewRef.current = null;
      pendingEditsRef.current.clear();
      const empty = createEmptyJournalDraftState();
      draftsRef.current = empty;
      clearJournalDrafts(storageRef.current);
      if (!unmountedRef.current) {
        setDrafts(empty);
        setStorageError(false);
      }
    };

    return {
      saveNewDraft,
      updateNewDraftTemplate,
      clearNewDraft,
      saveEditDraft,
      clearEditDraft,
      clearAllDrafts,
      flushPendingDrafts,
    };
  }, []);

  useEffect(() => {
    unmountedRef.current = false;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      const hasPending = pendingNewRef.current !== null || pendingEditsRef.current.size > 0;
      if (hasPending) {
        actions.flushPendingDrafts();
      }
      if (hasAnyJournalDrafts(draftsRef.current)) {
        event.preventDefault();
        event.returnValue = '';
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        actions.flushPendingDrafts();
      }
    };

    const handlePageHide = () => {
      actions.flushPendingDrafts();
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      unmountedRef.current = true;
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      actions.flushPendingDrafts();
    };
  }, [actions]);

  const unsavedDraftCount = countJournalDrafts(drafts);
  const hasUnsavedDrafts = unsavedDraftCount > 0;

  return {
    drafts,
    hasUnsavedDrafts,
    unsavedDraftCount,
    storageError,
    ...actions,
  };
}
