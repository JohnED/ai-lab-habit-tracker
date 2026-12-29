import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import {
  JOURNAL_FILTER_TABS,
  JOURNAL_TEMPLATES,
  buildUnifiedJournalFeed,
  extractPlainText,
  formatDisplayDate,
  formatJournalTime,
  getJournalTemplateById,
  sanitizeJournalHtml,
  type JournalCategoryFilter,
  type JournalEntry,
  type JournalEntryInput,
  type JournalState,
  type MigraineState,
  type MoodState,
  type Result,
  type StressState,
} from '../domain/habits';
import type { JournalDraftState } from '../storage/journalDraftStorage';
import styles from './JournalSection.module.css';

export interface JournalSectionProps {
  journalState: JournalState;
  moodState: MoodState;
  stressState: StressState;
  migraineState: MigraineState;
  drafts?: JournalDraftState;
  draftStorageError?: boolean;
  onAddJournalEntry: (input: JournalEntryInput) => Result<JournalEntry>;
  onUpdateJournalEntry: (
    entryId: string,
    input: { contentHtml: string; templateId?: string | null }
  ) => Result<JournalEntry>;
  onDeleteJournalEntry: (entryId: string) => Result<void>;
  onSaveNewDraft?: (contentHtml: string, templateId: string | null, immediate?: boolean) => void;
  onUpdateNewDraftTemplate?: (templateId: string | null) => void;
  onClearNewDraft?: () => void;
  onSaveEditDraft?: (
    entryId: string,
    contentHtml: string,
    baseUpdatedAt: string,
    immediate?: boolean
  ) => void;
  onClearEditDraft?: (entryId: string) => void;
}

type FormatCommand = 'bold' | 'italic' | 'underline' | 'insertOrderedList' | 'insertUnorderedList';

type ComposerState =
  | { status: 'normal' }
  | { status: 'error'; error: string }
  | { status: 'confirm_discard' }
  | { status: 'confirm_template_replace'; pendingTemplateId: string };

type RowActionState =
  | { status: 'idle' }
  | {
      status: 'editing';
      entryId: string;
      baseUpdatedAt: string;
      error?: string;
      confirmDiscard: boolean;
    }
  | { status: 'confirm_delete'; entryId: string }
  | { status: 'confirm_discard_orphan'; entryId: string };

function applyFormatCommand(
  editor: HTMLDivElement | null,
  command: FormatCommand,
  onAfterFormat?: () => void
): void {
  if (!editor) return;
  editor.focus();
  if (typeof document.execCommand === 'function') {
    document.execCommand(command, false);
  }
  onAfterFormat?.();
}

function handleRichKeyDown(
  event: KeyboardEvent<HTMLDivElement>,
  editor: HTMLDivElement | null,
  onAfterFormat?: () => void
): void {
  if (!(event.ctrlKey || event.metaKey)) return;
  const key = event.key.toLowerCase();
  if (key === 'b') {
    event.preventDefault();
    applyFormatCommand(editor, 'bold', onAfterFormat);
  } else if (key === 'i') {
    event.preventDefault();
    applyFormatCommand(editor, 'italic', onAfterFormat);
  } else if (key === 'u') {
    event.preventDefault();
    applyFormatCommand(editor, 'underline', onAfterFormat);
  }
}

function FormattingToolbar({
  editorRef,
  label,
  onAfterFormat,
}: {
  editorRef: RefObject<HTMLDivElement | null>;
  label: string;
  onAfterFormat?: () => void;
}) {
  return (
    <div className={styles.toolbar} role="toolbar" aria-label={label}>
      <button
        type="button"
        className={styles.toolBtn}
        aria-label="Bold"
        title="Bold (Ctrl/Cmd+B)"
        onClick={() => applyFormatCommand(editorRef.current, 'bold', onAfterFormat)}
      >
        <strong>B</strong>
      </button>
      <button
        type="button"
        className={styles.toolBtn}
        aria-label="Italic"
        title="Italic (Ctrl/Cmd+I)"
        onClick={() => applyFormatCommand(editorRef.current, 'italic', onAfterFormat)}
      >
        <em>I</em>
      </button>
      <button
        type="button"
        className={styles.toolBtn}
        aria-label="Underline"
        title="Underline (Ctrl/Cmd+U)"
        onClick={() => applyFormatCommand(editorRef.current, 'underline', onAfterFormat)}
      >
        <u>U</u>
      </button>
      <button
        type="button"
        className={styles.toolBtn}
        aria-label="Numbered list"
        title="Numbered list"
        onClick={() => applyFormatCommand(editorRef.current, 'insertOrderedList', onAfterFormat)}
      >
        1.
      </button>
      <button
        type="button"
        className={styles.toolBtn}
        aria-label="Bulleted list"
        title="Bulleted list"
        onClick={() => applyFormatCommand(editorRef.current, 'insertUnorderedList', onAfterFormat)}
      >
        •
      </button>
    </div>
  );
}

function DiscardDraftControl({
  confirming,
  onRequestConfirm,
  onConfirm,
  onCancel,
  ariaLabelPrefix = 'draft',
}: {
  confirming: boolean;
  onRequestConfirm: () => void;
  onConfirm: () => void;
  onCancel: () => void;
  ariaLabelPrefix?: string;
}) {
  if (confirming) {
    return (
      <div className={styles.draftActionGroup}>
        <button
          type="button"
          className={styles.btnDangerGhost}
          aria-label={`Confirm discard ${ariaLabelPrefix}`}
          onClick={onConfirm}
        >
          Confirm discard
        </button>
        <button type="button" className={styles.btnLink} onClick={onCancel}>
          Cancel
        </button>
      </div>
    );
  }
  return (
    <button
      type="button"
      className={styles.draftDiscardBtn}
      aria-label={`Discard ${ariaLabelPrefix}`}
      onClick={onRequestConfirm}
    >
      Discard
    </button>
  );
}

export function JournalSection({
  journalState,
  moodState,
  stressState,
  migraineState,
  drafts,
  draftStorageError = false,
  onAddJournalEntry,
  onUpdateJournalEntry,
  onDeleteJournalEntry,
  onSaveNewDraft,
  onUpdateNewDraftTemplate,
  onClearNewDraft,
  onSaveEditDraft,
  onClearEditDraft,
}: JournalSectionProps) {
  const [activeTab, setActiveTab] = useState<JournalCategoryFilter>('all');
  const [templateId, setTemplateId] = useState<string>(() => drafts?.newEntry?.templateId ?? '');
  const [composerState, setComposerState] = useState<ComposerState>({ status: 'normal' });
  const [rowAction, setRowAction] = useState<RowActionState>({ status: 'idle' });

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const composerRef = useRef<HTMLDivElement | null>(null);
  const editRef = useRef<HTMLDivElement | null>(null);
  const didRestoreNewRef = useRef(false);

  // Restore any saved new-entry draft HTML into the uncontrolled composer once on mount.
  useEffect(() => {
    if (didRestoreNewRef.current) return;
    didRestoreNewRef.current = true;
    const savedNew = drafts?.newEntry;
    if (savedNew && composerRef.current) {
      composerRef.current.innerHTML = sanitizeJournalHtml(savedNew.contentHtml);
    }
  }, [drafts?.newEntry]);

  const savedEntriesById = useMemo(() => {
    const map = new Map<string, JournalEntry>();
    for (const entry of journalState.entries) {
      map.set(entry.id, entry);
    }
    return map;
  }, [journalState.entries]);

  const orphanedEditDrafts = useMemo(() => {
    if (!drafts?.edits) return [];
    return Object.entries(drafts.edits)
      .filter(([entryId]) => !savedEntriesById.has(entryId))
      .map(([entryId, draft]) => ({ entryId, draft }));
  }, [drafts?.edits, savedEntriesById]);

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = JOURNAL_FILTER_TABS.length;
    let nextIndex = -1;
    if (e.key === 'ArrowRight') nextIndex = (index + 1) % count;
    else if (e.key === 'ArrowLeft') nextIndex = (index - 1 + count) % count;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = count - 1;
    if (nextIndex === -1) return;
    e.preventDefault();
    setActiveTab(JOURNAL_FILTER_TABS[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  };

  const feedItems = useMemo(
    () =>
      buildUnifiedJournalFeed({
        journalState,
        moodState,
        stressState,
        migraineState,
        filter: activeTab,
      }),
    [journalState, moodState, stressState, migraineState, activeTab]
  );

  const persistNewDraft = (immediate = false) => {
    onSaveNewDraft?.(composerRef.current?.innerHTML ?? '', templateId || null, immediate);
  };

  const persistEditDraft = (entryId: string, immediate = false) => {
    if (rowAction.status !== 'editing' || rowAction.entryId !== entryId) return;
    onSaveEditDraft?.(
      entryId,
      editRef.current?.innerHTML ?? '',
      rowAction.baseUpdatedAt,
      immediate
    );
  };

  const applyTemplateSelection = (nextTemplateId: string) => {
    const template = getJournalTemplateById(nextTemplateId || null);
    const sanitizedStarter = sanitizeJournalHtml(template.starterHtml);
    setTemplateId(nextTemplateId);
    setComposerState({ status: 'normal' });
    if (composerRef.current) {
      composerRef.current.innerHTML = sanitizedStarter;
    }
    if (extractPlainText(sanitizedStarter)) {
      onSaveNewDraft?.(sanitizedStarter, nextTemplateId || null, true);
    } else {
      onUpdateNewDraftTemplate?.(nextTemplateId || null);
      onClearNewDraft?.();
    }
  };

  const handleTemplateSelectChange = (nextTemplateId: string) => {
    if (nextTemplateId === templateId) return;
    const currentPlainText = extractPlainText(composerRef.current?.innerHTML ?? '');
    if (currentPlainText) {
      setComposerState({
        status: 'confirm_template_replace',
        pendingTemplateId: nextTemplateId,
      });
      return;
    }
    applyTemplateSelection(nextTemplateId);
  };

  const handleSaveNew = () => {
    const html = composerRef.current?.innerHTML ?? '';
    const result = onAddJournalEntry({
      contentHtml: html,
      templateId: templateId || null,
    });
    if (!result.ok) {
      setComposerState({ status: 'error', error: result.error });
      return;
    }
    setComposerState({ status: 'normal' });
    setTemplateId('');
    if (composerRef.current) {
      composerRef.current.innerHTML = '';
    }
    onClearNewDraft?.();
  };

  const handleDiscardNew = () => {
    if (composerRef.current) {
      composerRef.current.innerHTML = '';
    }
    setComposerState({ status: 'normal' });
    onClearNewDraft?.();
  };

  const handleStartEdit = (entryId: string, contentHtml: string, baseUpdatedAt: string) => {
    setRowAction({
      status: 'editing',
      entryId,
      baseUpdatedAt,
      confirmDiscard: false,
    });
    window.requestAnimationFrame(() => {
      if (editRef.current) {
        editRef.current.innerHTML = sanitizeJournalHtml(contentHtml);
        editRef.current.focus();
      }
    });
  };

  const handleSaveEdit = (entryId: string) => {
    const html = editRef.current?.innerHTML ?? '';
    const result = onUpdateJournalEntry(entryId, { contentHtml: html });
    if (!result.ok) {
      setRowAction((prev) =>
        prev.status === 'editing' && prev.entryId === entryId
          ? { ...prev, error: result.error }
          : prev
      );
      return;
    }
    setRowAction({ status: 'idle' });
    onClearEditDraft?.(entryId);
  };

  const handleDiscardEdit = (entryId: string) => {
    setRowAction((prev) =>
      (prev.status === 'editing' || prev.status === 'confirm_discard_orphan') &&
      prev.entryId === entryId
        ? { status: 'idle' }
        : prev
    );
    onClearEditDraft?.(entryId);
  };

  const handleMoveOrphanDraftToNew = (entryId: string, draftHtml: string) => {
    const safeDraft = sanitizeJournalHtml(draftHtml);
    const currentNew = sanitizeJournalHtml(composerRef.current?.innerHTML ?? '');
    const combined = currentNew ? `${currentNew}${safeDraft}` : safeDraft;
    if (composerRef.current) {
      composerRef.current.innerHTML = combined;
      composerRef.current.focus();
    }
    onSaveNewDraft?.(combined, templateId || null, true);
    setRowAction((prev) =>
      (prev.status === 'editing' || prev.status === 'confirm_discard_orphan') &&
      prev.entryId === entryId
        ? { status: 'idle' }
        : prev
    );
    onClearEditDraft?.(entryId);
  };

  const hasNewDraft = Boolean(drafts?.newEntry);

  return (
    <section className={styles.section} aria-labelledby="journal-section-heading">
      <div className={styles.header}>
        <div>
          <h2 id="journal-section-heading" tabIndex={-1} className={styles.title}>
            Journal
          </h2>
          <p className={styles.subtitle}>
            Unified newest-first feed of standalone journal entries and tracker notes.
          </p>
        </div>
      </div>

      <div className={styles.tabList} role="tablist" aria-label="Journal category filter">
        {JOURNAL_FILTER_TABS.map((tab, index) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              type="button"
              role="tab"
              id={`journal-tab-${tab.id}`}
              aria-selected={isSelected}
              aria-controls="journal-feed-panel"
              tabIndex={isSelected ? 0 : -1}
              className={isSelected ? styles.tabActive : styles.tab}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, index)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className={styles.composer}>
        <div className={styles.composerTop}>
          <span id="journal-composer-label" className={styles.subtitle}>
            New journal entry (stamped with current local date &amp; time)
          </span>
          <div className={styles.templateField}>
            <label htmlFor="journal-template-select">Template</label>
            <select
              id="journal-template-select"
              name="journalTemplate"
              className={styles.templateSelect}
              value={templateId}
              onChange={(e) => handleTemplateSelectChange(e.target.value)}
            >
              {JOURNAL_TEMPLATES.map((tpl) => (
                <option key={tpl.id ?? 'freeform'} value={tpl.id ?? ''}>
                  {tpl.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {composerState.status === 'confirm_template_replace' && (
          <div className={styles.draftBar} role="status">
            <span className={styles.draftBadge}>
              Replace unsaved text with{' '}
              {getJournalTemplateById(composerState.pendingTemplateId || null).label}?
            </span>
            <div className={styles.draftActionGroup}>
              <button
                type="button"
                className={styles.btnDangerGhost}
                onClick={() => applyTemplateSelection(composerState.pendingTemplateId)}
              >
                Replace
              </button>
              <button
                type="button"
                className={styles.btnLink}
                onClick={() => setComposerState({ status: 'normal' })}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {hasNewDraft && (
          <div className={styles.draftBar} role="status">
            <span className={styles.draftBadge}>Unsaved draft · saved locally</span>
            <DiscardDraftControl
              confirming={composerState.status === 'confirm_discard'}
              onRequestConfirm={() => setComposerState({ status: 'confirm_discard' })}
              onConfirm={handleDiscardNew}
              onCancel={() => setComposerState({ status: 'normal' })}
              ariaLabelPrefix="new journal draft"
            />
          </div>
        )}

        <FormattingToolbar
          editorRef={composerRef}
          label="Text formatting"
          onAfterFormat={() => persistNewDraft(true)}
        />

        <div
          ref={composerRef}
          id="journal-composer-editor"
          role="textbox"
          aria-multiline="true"
          aria-labelledby="journal-composer-label"
          contentEditable
          suppressContentEditableWarning
          className={styles.editor}
          onInput={() => persistNewDraft(false)}
          onBlur={() => persistNewDraft(true)}
          onKeyDown={(e) => handleRichKeyDown(e, composerRef.current, () => persistNewDraft(true))}
        />

        {draftStorageError && (
          <p className={styles.error} role="alert">
            Unable to save draft locally — save your entry manually.
          </p>
        )}

        <div className={styles.composerActions}>
          {composerState.status === 'error' ? (
            <p className={styles.error} role="alert">
              {composerState.error}
            </p>
          ) : (
            <span />
          )}
          <button type="button" className={styles.btnPrimary} onClick={handleSaveNew}>
            Add journal entry
          </button>
        </div>
      </div>

      {orphanedEditDrafts.map(({ entryId, draft }) => (
        <div key={entryId} className={styles.draftNotice} role="status">
          <div className={styles.draftNoticeRow}>
            <span>Unsaved edit draft for a deleted entry</span>
            <div className={styles.draftNoticeActions}>
              <button
                type="button"
                className={styles.draftDiscardBtn}
                onClick={() => handleMoveOrphanDraftToNew(entryId, draft.contentHtml)}
              >
                Move to new entry
              </button>
              <DiscardDraftControl
                confirming={
                  rowAction.status === 'confirm_discard_orphan' && rowAction.entryId === entryId
                }
                onRequestConfirm={() => setRowAction({ status: 'confirm_discard_orphan', entryId })}
                onConfirm={() => handleDiscardEdit(entryId)}
                onCancel={() => setRowAction({ status: 'idle' })}
                ariaLabelPrefix="deleted entry draft"
              />
            </div>
          </div>
          <div
            className={`${styles.richBody} ${styles.draftPreview}`}
            dangerouslySetInnerHTML={{ __html: sanitizeJournalHtml(draft.contentHtml) }}
          />
        </div>
      ))}

      <div id="journal-feed-panel" role="tabpanel" aria-labelledby={`journal-tab-${activeTab}`}>
        {feedItems.length === 0 ? (
          <p className={styles.emptyState}>
            No entries yet. Write a standalone journal entry above or add a note on any tracker
            check-in.
          </p>
        ) : (
          <ul className={styles.feed} aria-label="Journal entries">
            {feedItems.map((item) => {
              const entryId = item.journalEntryId;
              const savedEntry = entryId ? savedEntriesById.get(entryId) : undefined;
              const editDraft = entryId ? drafts?.edits?.[entryId] : undefined;
              const activeEdit =
                entryId !== undefined &&
                rowAction.status === 'editing' &&
                rowAction.entryId === entryId
                  ? rowAction
                  : null;
              const isEditing = activeEdit !== null;
              const isConfirmingDelete =
                entryId !== undefined &&
                rowAction.status === 'confirm_delete' &&
                rowAction.entryId === entryId;
              const isConfirmingDiscardOrphan =
                entryId !== undefined &&
                rowAction.status === 'confirm_discard_orphan' &&
                rowAction.entryId === entryId;
              const hasConflict = Boolean(
                savedEntry && editDraft && savedEntry.updatedAt !== editDraft.baseUpdatedAt
              );

              return (
                <li key={item.id} className={styles.card}>
                  <div className={styles.cardHeader}>
                    <div className={styles.cardMeta}>
                      <span className={styles.badge}>{item.sourceLabel}</span>
                      <span>
                        {formatDisplayDate(item.date)} · {formatJournalTime(item.timestamp)}
                      </span>
                      {item.metaLabel && <span>{item.metaLabel}</span>}
                      {item.updatedAt && <span>(edited)</span>}
                    </div>
                    {entryId && savedEntry && !isEditing && (
                      <div className={styles.cardActions}>
                        <button
                          type="button"
                          className={styles.btnLink}
                          onClick={() => {
                            if (editDraft && !hasConflict) {
                              handleStartEdit(
                                entryId,
                                editDraft.contentHtml,
                                editDraft.baseUpdatedAt
                              );
                            } else {
                              handleStartEdit(
                                entryId,
                                item.contentHtml ?? '',
                                savedEntry.updatedAt
                              );
                            }
                          }}
                        >
                          Edit
                        </button>
                        {isConfirmingDelete ? (
                          <>
                            <button
                              type="button"
                              className={styles.btnLink}
                              onClick={() => {
                                const res = onDeleteJournalEntry(entryId);
                                if (res.ok) {
                                  onClearEditDraft?.(entryId);
                                } else {
                                  setComposerState({ status: 'error', error: res.error });
                                }
                                setRowAction({ status: 'idle' });
                              }}
                            >
                              Confirm delete
                            </button>
                            <button
                              type="button"
                              className={styles.btnLink}
                              onClick={() => setRowAction({ status: 'idle' })}
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className={styles.btnLink}
                            onClick={() => setRowAction({ status: 'confirm_delete', entryId })}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {!isEditing && entryId && savedEntry && editDraft && (
                    <div className={styles.draftNotice} role="status">
                      <div className={styles.draftNoticeRow}>
                        <span>
                          {hasConflict
                            ? 'Unsaved edit draft — a newer saved version exists'
                            : 'Unsaved edit draft · saved locally'}
                        </span>
                        <div className={styles.draftNoticeActions}>
                          <button
                            type="button"
                            className={styles.draftDiscardBtn}
                            onClick={() =>
                              handleStartEdit(
                                entryId,
                                editDraft.contentHtml,
                                hasConflict ? savedEntry.updatedAt : editDraft.baseUpdatedAt
                              )
                            }
                          >
                            {hasConflict ? 'Restore draft' : 'Resume edit'}
                          </button>
                          <DiscardDraftControl
                            confirming={isConfirmingDiscardOrphan}
                            onRequestConfirm={() =>
                              setRowAction({ status: 'confirm_discard_orphan', entryId })
                            }
                            onConfirm={() => handleDiscardEdit(entryId)}
                            onCancel={() => setRowAction({ status: 'idle' })}
                            ariaLabelPrefix="edit draft"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {activeEdit && entryId ? (
                    <div className={styles.composer}>
                      {editDraft && (
                        <div className={styles.draftBar} role="status">
                          <span className={styles.draftBadge}>Unsaved draft · saved locally</span>
                          <DiscardDraftControl
                            confirming={activeEdit.confirmDiscard}
                            onRequestConfirm={() =>
                              setRowAction((prev) =>
                                prev.status === 'editing' && prev.entryId === entryId
                                  ? { ...prev, confirmDiscard: true }
                                  : prev
                              )
                            }
                            onConfirm={() => handleDiscardEdit(entryId)}
                            onCancel={() =>
                              setRowAction((prev) =>
                                prev.status === 'editing' && prev.entryId === entryId
                                  ? { ...prev, confirmDiscard: false }
                                  : prev
                              )
                            }
                            ariaLabelPrefix="edit draft"
                          />
                        </div>
                      )}
                      <FormattingToolbar
                        editorRef={editRef}
                        label="Edit formatting"
                        onAfterFormat={() => persistEditDraft(entryId, true)}
                      />
                      <div
                        ref={editRef}
                        role="textbox"
                        aria-multiline="true"
                        aria-label="Edit journal entry"
                        contentEditable
                        suppressContentEditableWarning
                        className={styles.editor}
                        onInput={() => persistEditDraft(entryId, false)}
                        onBlur={() => persistEditDraft(entryId, true)}
                        onKeyDown={(e) =>
                          handleRichKeyDown(e, editRef.current, () =>
                            persistEditDraft(entryId, true)
                          )
                        }
                      />
                      {activeEdit.error && (
                        <p className={styles.error} role="alert">
                          {activeEdit.error}
                        </p>
                      )}
                      <div className={styles.cardActions}>
                        <button
                          type="button"
                          className={styles.btnPrimary}
                          onClick={() => handleSaveEdit(entryId)}
                        >
                          Save changes
                        </button>
                        <button
                          type="button"
                          className={styles.btnSecondary}
                          onClick={() => {
                            persistEditDraft(entryId, true);
                            setRowAction({ status: 'idle' });
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : item.contentHtml ? (
                    <div
                      className={styles.richBody}
                      dangerouslySetInnerHTML={{ __html: sanitizeJournalHtml(item.contentHtml) }}
                    />
                  ) : (
                    <div className={styles.cardBody}>{item.plainText}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
