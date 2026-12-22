import { useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import {
  JOURNAL_FILTER_TABS,
  JOURNAL_TEMPLATES,
  buildUnifiedJournalFeed,
  formatDisplayDate,
  formatJournalTime,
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
import styles from './JournalSection.module.css';

export interface JournalSectionProps {
  journalState: JournalState;
  moodState: MoodState;
  stressState: StressState;
  migraineState: MigraineState;
  onAddJournalEntry: (input: JournalEntryInput) => Result<JournalEntry>;
  onUpdateJournalEntry: (
    entryId: string,
    input: { contentHtml: string; templateId?: string | null }
  ) => Result<JournalEntry>;
  onDeleteJournalEntry: (entryId: string) => Result<void>;
}

type FormatCommand = 'bold' | 'italic' | 'underline' | 'insertOrderedList' | 'insertUnorderedList';

function applyFormatCommand(editor: HTMLDivElement | null, command: FormatCommand): void {
  if (!editor) return;
  editor.focus();
  if (typeof document.execCommand === 'function') {
    document.execCommand(command, false);
  }
}

function handleRichKeyDown(
  event: KeyboardEvent<HTMLDivElement>,
  editor: HTMLDivElement | null
): void {
  if (!(event.ctrlKey || event.metaKey)) return;
  const key = event.key.toLowerCase();
  if (key === 'b') {
    event.preventDefault();
    applyFormatCommand(editor, 'bold');
  } else if (key === 'i') {
    event.preventDefault();
    applyFormatCommand(editor, 'italic');
  } else if (key === 'u') {
    event.preventDefault();
    applyFormatCommand(editor, 'underline');
  }
}

function FormattingToolbar({
  editorRef,
  label,
}: {
  editorRef: RefObject<HTMLDivElement | null>;
  label: string;
}) {
  return (
    <div className={styles.toolbar} role="toolbar" aria-label={label}>
      <button
        type="button"
        className={styles.toolBtn}
        aria-label="Bold"
        title="Bold (Ctrl/Cmd+B)"
        onClick={() => applyFormatCommand(editorRef.current, 'bold')}
      >
        <strong>B</strong>
      </button>
      <button
        type="button"
        className={styles.toolBtn}
        aria-label="Italic"
        title="Italic (Ctrl/Cmd+I)"
        onClick={() => applyFormatCommand(editorRef.current, 'italic')}
      >
        <em>I</em>
      </button>
      <button
        type="button"
        className={styles.toolBtn}
        aria-label="Underline"
        title="Underline (Ctrl/Cmd+U)"
        onClick={() => applyFormatCommand(editorRef.current, 'underline')}
      >
        <u>U</u>
      </button>
      <button
        type="button"
        className={styles.toolBtn}
        aria-label="Numbered list"
        title="Numbered list"
        onClick={() => applyFormatCommand(editorRef.current, 'insertOrderedList')}
      >
        1.
      </button>
      <button
        type="button"
        className={styles.toolBtn}
        aria-label="Bulleted list"
        title="Bulleted list"
        onClick={() => applyFormatCommand(editorRef.current, 'insertUnorderedList')}
      >
        •
      </button>
    </div>
  );
}

export function JournalSection({
  journalState,
  moodState,
  stressState,
  migraineState,
  onAddJournalEntry,
  onUpdateJournalEntry,
  onDeleteJournalEntry,
}: JournalSectionProps) {
  const [activeTab, setActiveTab] = useState<JournalCategoryFilter>('all');
  const [templateId, setTemplateId] = useState<string>('');
  const [composerError, setComposerError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const composerRef = useRef<HTMLDivElement | null>(null);
  const editRef = useRef<HTMLDivElement | null>(null);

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

  const handleSaveNew = () => {
    const html = composerRef.current?.innerHTML ?? '';
    const result = onAddJournalEntry({
      contentHtml: html,
      templateId: templateId || null,
    });
    if (!result.ok) {
      setComposerError(result.error);
      return;
    }
    setComposerError(null);
    if (composerRef.current) {
      composerRef.current.innerHTML = '';
    }
  };

  const handleStartEdit = (entryId: string, contentHtml: string) => {
    setEditingId(entryId);
    setEditError(null);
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
      setEditError(result.error);
      return;
    }
    setEditError(null);
    setEditingId(null);
  };

  return (
    <section className={styles.section} aria-labelledby="journal-section-heading">
      <div className={styles.header}>
        <div>
          <h2 id="journal-section-heading" className={styles.title}>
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
              onChange={(e) => setTemplateId(e.target.value)}
            >
              {JOURNAL_TEMPLATES.map((tpl) => (
                <option key={tpl.id ?? 'freeform'} value={tpl.id ?? ''}>
                  {tpl.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <FormattingToolbar editorRef={composerRef} label="Text formatting" />

        <div
          ref={composerRef}
          id="journal-composer-editor"
          role="textbox"
          aria-multiline="true"
          aria-labelledby="journal-composer-label"
          contentEditable
          suppressContentEditableWarning
          className={styles.editor}
          onKeyDown={(e) => handleRichKeyDown(e, composerRef.current)}
        />

        <div className={styles.composerActions}>
          {composerError ? (
            <p className={styles.error} role="alert">
              {composerError}
            </p>
          ) : (
            <span />
          )}
          <button type="button" className={styles.btnPrimary} onClick={handleSaveNew}>
            Add journal entry
          </button>
        </div>
      </div>

      <div id="journal-feed-panel" role="tabpanel" aria-labelledby={`journal-tab-${activeTab}`}>
        {feedItems.length === 0 ? (
          <p className={styles.emptyState}>
            No entries yet. Write a standalone journal entry above or add a note on any tracker
            check-in.
          </p>
        ) : (
          <ul className={styles.feed} aria-label="Journal entries">
            {feedItems.map((item) => {
              const isEditing =
                item.journalEntryId !== undefined && editingId === item.journalEntryId;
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
                    {item.journalEntryId && !isEditing && (
                      <div className={styles.cardActions}>
                        <button
                          type="button"
                          className={styles.btnLink}
                          onClick={() => {
                            setConfirmDeleteId(null);
                            handleStartEdit(item.journalEntryId!, item.contentHtml ?? '');
                          }}
                        >
                          Edit
                        </button>
                        {confirmDeleteId === item.journalEntryId ? (
                          <>
                            <button
                              type="button"
                              className={styles.btnLink}
                              onClick={() => {
                                const res = onDeleteJournalEntry(item.journalEntryId!);
                                if (!res.ok) {
                                  setComposerError(res.error);
                                }
                                setConfirmDeleteId(null);
                              }}
                            >
                              Confirm delete
                            </button>
                            <button
                              type="button"
                              className={styles.btnLink}
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className={styles.btnLink}
                            onClick={() => setConfirmDeleteId(item.journalEntryId!)}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {isEditing && item.journalEntryId ? (
                    <div className={styles.composer}>
                      <FormattingToolbar editorRef={editRef} label="Edit formatting" />
                      <div
                        ref={editRef}
                        role="textbox"
                        aria-multiline="true"
                        aria-label="Edit journal entry"
                        contentEditable
                        suppressContentEditableWarning
                        className={styles.editor}
                        onKeyDown={(e) => handleRichKeyDown(e, editRef.current)}
                      />
                      {editError && (
                        <p className={styles.error} role="alert">
                          {editError}
                        </p>
                      )}
                      <div className={styles.cardActions}>
                        <button
                          type="button"
                          className={styles.btnPrimary}
                          onClick={() => handleSaveEdit(item.journalEntryId!)}
                        >
                          Save changes
                        </button>
                        <button
                          type="button"
                          className={styles.btnSecondary}
                          onClick={() => {
                            setEditingId(null);
                            setEditError(null);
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
