import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  addJournalEntry,
  createEmptyJournalState,
  createEmptyMigraineState,
  createEmptyMoodState,
  createEmptyStressState,
  logMoodEntry,
  logStressEntry,
  ok,
} from '../domain/habits';
import { JournalSection } from './JournalSection';

describe('JournalSection', () => {
  it('renders empty state and accessible category tabs', () => {
    render(
      <JournalSection
        journalState={createEmptyJournalState()}
        moodState={createEmptyMoodState()}
        stressState={createEmptyStressState()}
        migraineState={createEmptyMigraineState()}
        onAddJournalEntry={vi.fn()}
        onUpdateJournalEntry={vi.fn()}
        onDeleteJournalEntry={vi.fn()}
      />
    );

    const tablist = screen.getByRole('tablist', { name: /journal category filter/i });
    const tabs = within(tablist).getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual([
      'All',
      'Journal',
      'Mood',
      'Work Stress',
      'Home Stress',
      'Migraines',
    ]);
    expect(screen.getByText(/no entries yet/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/template/i)).toHaveValue('');
  });

  it('filters aggregated entries across tabs and saves a new formatted entry', async () => {
    const user = userEvent.setup();
    const moodState = logMoodEntry(
      createEmptyMoodState(),
      8,
      'Feeling sharp',
      new Date(2026, 11, 16, 9, 0, 0)
    ).state;
    const stressState = logStressEntry(
      createEmptyStressState(),
      'work',
      5,
      'Busy sprint',
      new Date(2026, 11, 16, 11, 0, 0)
    ).state;
    const journalState = addJournalEntry(
      createEmptyJournalState(),
      { id: 'j1', contentHtml: '<p><strong>Daily</strong> wrap-up</p>' },
      new Date(2026, 11, 16, 15, 0, 0)
    ).state;

    const onAdd = vi.fn().mockImplementation((input) =>
      ok({
        id: 'j2',
        contentHtml: input.contentHtml,
        plainText: 'New note',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        date: '2026-12-16',
        templateId: null,
      })
    );

    render(
      <JournalSection
        journalState={journalState}
        moodState={moodState}
        stressState={stressState}
        migraineState={createEmptyMigraineState()}
        onAddJournalEntry={onAdd}
        onUpdateJournalEntry={vi.fn()}
        onDeleteJournalEntry={vi.fn()}
      />
    );

    const list = screen.getByRole('list', { name: /journal entries/i });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);

    await user.click(screen.getByRole('tab', { name: 'Mood' }));
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText('Feeling sharp')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'All' }));
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);

    const editor = screen.getByRole('textbox', { name: /new journal entry/i });
    editor.innerHTML = '<p><strong>New</strong> note</p>';
    await user.click(screen.getByRole('button', { name: /add journal entry/i }));
    expect(onAdd).toHaveBeenCalledWith({
      contentHtml: '<p><strong>New</strong> note</p>',
      templateId: null,
    });
  });

  it('validates empty entries, supports formatting shortcuts, edits/deletes, and filters all remaining tabs safely', async () => {
    const user = userEvent.setup();
    const originalExec = document.execCommand;
    const execMock = vi.fn(() => true);
    document.execCommand = execMock;

    try {
      const journalState = addJournalEntry(
        createEmptyJournalState(),
        { id: 'j1', contentHtml: '<<x>script>alert(1)</<x>script><p>Original</p>' },
        new Date(2026, 11, 16, 15, 0, 0)
      ).state;
      const onAdd = vi.fn(() => ({ ok: false as const, error: 'Journal entry cannot be empty.' }));
      const onUpdate = vi.fn(() =>
        ok({
          id: 'j1',
          contentHtml: '<p>Edited</p>',
          plainText: 'Edited',
          createdAt: new Date(2026, 11, 16, 15, 0, 0).toISOString(),
          updatedAt: new Date(2026, 11, 16, 16, 0, 0).toISOString(),
          date: '2026-12-16',
          templateId: null,
        })
      );
      const onDelete = vi.fn(() => ok());

      render(
        <JournalSection
          journalState={journalState}
          moodState={createEmptyMoodState()}
          stressState={createEmptyStressState()}
          migraineState={createEmptyMigraineState()}
          onAddJournalEntry={onAdd}
          onUpdateJournalEntry={onUpdate}
          onDeleteJournalEntry={onDelete}
        />
      );

      // No injected script tag survives rendering
      expect(document.querySelector('script')).toBeNull();

      // Empty save surfaces validation error
      await user.click(screen.getByRole('button', { name: /add journal entry/i }));
      expect(screen.getByRole('alert')).toHaveTextContent(/cannot be empty/i);

      // Toolbar buttons & shortcuts invoke execCommand
      const editor = screen.getByRole('textbox', { name: /new journal entry/i });
      await user.click(screen.getByRole('button', { name: 'Bold' }));
      expect(execMock).toHaveBeenCalledWith('bold', false);
      editor.focus();
      await user.keyboard('{Control>}i{/Control}');
      expect(execMock).toHaveBeenCalledWith('italic', false);

      // Edit & save
      await user.click(screen.getByRole('button', { name: 'Edit' }));
      const editBox = screen.getByRole('textbox', { name: /edit journal entry/i });
      await waitFor(() => expect(editBox.innerHTML).toContain('Original'));
      editBox.innerHTML = '<p>Edited</p>';
      await user.click(screen.getByRole('button', { name: /save changes/i }));
      expect(onUpdate).toHaveBeenCalledWith('j1', { contentHtml: '<p>Edited</p>' });

      // Delete (requires two-step confirmation)
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      expect(onDelete).not.toHaveBeenCalled();
      await user.click(screen.getByRole('button', { name: 'Confirm delete' }));
      expect(onDelete).toHaveBeenCalledWith('j1');

      // Keyboard arrow navigation across tabs (roving tabIndex)
      const allTab = screen.getByRole('tab', { name: 'All' });
      allTab.focus();
      await user.keyboard('{ArrowRight}');
      expect(screen.getByRole('tab', { name: 'Journal' })).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('tab', { name: 'Journal' })).toHaveFocus();

      // Remaining tabs switch cleanly
      for (const tabName of ['Work Stress', 'Home Stress', 'Migraines']) {
        await user.click(screen.getByRole('tab', { name: tabName }));
        expect(screen.getByRole('tab', { name: tabName })).toHaveAttribute('aria-selected', 'true');
      }
    } finally {
      document.execCommand = originalExec;
    }
  });

  it('restores sanitized new-entry draft, flushes on toolbar format/blur, supports two-step discard, and clears on save', async () => {
    const user = userEvent.setup();
    const originalExec = document.execCommand;
    document.execCommand = vi.fn(() => true);

    try {
      const onSaveNewDraft = vi.fn();
      const onUpdateNewDraftTemplate = vi.fn();
      const onClearNewDraft = vi.fn();
      const onAdd = vi.fn((input) =>
        ok({
          id: 'j-saved',
          contentHtml: input.contentHtml,
          plainText: 'Recovered',
          createdAt: '2026-12-22T17:00:00.000Z',
          updatedAt: '2026-12-22T17:00:00.000Z',
          date: '2026-12-22',
          templateId: null,
        })
      );

      render(
        <JournalSection
          journalState={createEmptyJournalState()}
          moodState={createEmptyMoodState()}
          stressState={createEmptyStressState()}
          migraineState={createEmptyMigraineState()}
          drafts={{
            version: 1,
            newEntry: {
              contentHtml: '<img src=x onerror="bad()"><p>Recovered draft</p>',
              templateId: null,
              updatedAt: '2026-12-22T17:00:00.000Z',
            },
          }}
          onAddJournalEntry={onAdd}
          onUpdateJournalEntry={vi.fn()}
          onDeleteJournalEntry={vi.fn()}
          onSaveNewDraft={onSaveNewDraft}
          onUpdateNewDraftTemplate={onUpdateNewDraftTemplate}
          onClearNewDraft={onClearNewDraft}
        />
      );

      const editor = screen.getByRole('textbox', { name: /new journal entry/i });
      expect(editor.innerHTML).toBe('<p>Recovered draft</p>');
      expect(editor.innerHTML).not.toContain('onerror');
      expect(screen.getByText(/unsaved draft · saved locally/i)).toBeInTheDocument();

      // Formatting toolbar click flushes immediately
      await user.click(screen.getByRole('button', { name: 'Bold' }));
      expect(onSaveNewDraft).toHaveBeenCalledWith('<p>Recovered draft</p>', null, true);

      // Two-step discard cancel preserves draft, confirm clears it
      await user.click(screen.getByRole('button', { name: /discard new journal draft/i }));
      expect(onClearNewDraft).not.toHaveBeenCalled();
      await user.click(screen.getByRole('button', { name: /^cancel$/i }));
      expect(onClearNewDraft).not.toHaveBeenCalled();
      await user.click(screen.getByRole('button', { name: /discard new journal draft/i }));
      await user.click(screen.getByRole('button', { name: /confirm discard new journal draft/i }));
      expect(onClearNewDraft).toHaveBeenCalledTimes(1);
      expect(editor.innerHTML).toBe('');

      // Saving an entry clears any draft
      editor.innerHTML = '<p>Final</p>';
      await user.click(screen.getByRole('button', { name: /add journal entry/i }));
      expect(onAdd).toHaveBeenCalledTimes(1);
      expect(onClearNewDraft).toHaveBeenCalledTimes(2);
    } finally {
      document.execCommand = originalExec;
    }
  });

  it('surfaces inline edit draft conflicts and deleted-entry drafts safely', async () => {
    const user = userEvent.setup();
    const journalState = addJournalEntry(
      createEmptyJournalState(),
      { id: 'j1', contentHtml: '<p>Newer cloud text</p>' },
      new Date(2026, 11, 22, 16, 0, 0)
    ).state;
    const onSaveNewDraft = vi.fn();
    const onClearEditDraft = vi.fn();

    render(
      <JournalSection
        journalState={journalState}
        moodState={createEmptyMoodState()}
        stressState={createEmptyStressState()}
        migraineState={createEmptyMigraineState()}
        drafts={{
          version: 1,
          edits: {
            j1: {
              contentHtml: '<p>My older edit draft</p>',
              baseUpdatedAt: '2026-12-22T15:00:00.000Z',
              updatedAt: '2026-12-22T16:05:00.000Z',
            },
            'j-deleted': {
              contentHtml: '<p>Orphaned note</p>',
              baseUpdatedAt: '2026-12-22T14:00:00.000Z',
              updatedAt: '2026-12-22T16:10:00.000Z',
            },
          },
        }}
        onAddJournalEntry={vi.fn()}
        onUpdateJournalEntry={vi.fn()}
        onDeleteJournalEntry={vi.fn()}
        onSaveNewDraft={onSaveNewDraft}
        onClearEditDraft={onClearEditDraft}
      />
    );

    // Concurrent edit conflict notice appears without overwriting saved entry
    expect(screen.getByText(/a newer saved version exists/i)).toBeInTheDocument();
    expect(screen.getByText('Newer cloud text')).toBeInTheDocument();

    // Deleted entry draft can be moved into the new-entry composer
    expect(screen.getByText(/unsaved edit draft for a deleted entry/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /move to new entry/i }));
    expect(onSaveNewDraft).toHaveBeenCalledWith('<p>Orphaned note</p>', null, true);
    expect(onClearEditDraft).toHaveBeenCalledWith('j-deleted');

    // Restore draft opens edit mode preloaded with the draft content
    await user.click(screen.getByRole('button', { name: /restore draft/i }));
    const editBox = screen.getByRole('textbox', { name: /edit journal entry/i });
    await waitFor(() => expect(editBox.innerHTML).toContain('My older edit draft'));
  });

  it('keeps row actions mutually exclusive across entries and orphaned drafts', async () => {
    const user = userEvent.setup();
    const stateA = addJournalEntry(
      createEmptyJournalState(),
      { id: 'entry-a', contentHtml: '<p>Entry A</p>' },
      new Date(2026, 11, 22, 16, 0, 0)
    ).state;
    const journalState = addJournalEntry(
      stateA,
      { id: 'entry-b', contentHtml: '<p>Entry B</p>' },
      new Date(2026, 11, 22, 15, 0, 0)
    ).state;

    render(
      <JournalSection
        journalState={journalState}
        moodState={createEmptyMoodState()}
        stressState={createEmptyStressState()}
        migraineState={createEmptyMigraineState()}
        drafts={{
          version: 1,
          edits: {
            'entry-orphan': {
              contentHtml: '<p>Orphan draft</p>',
              baseUpdatedAt: '2026-12-22T14:00:00.000Z',
              updatedAt: '2026-12-22T16:10:00.000Z',
            },
          },
        }}
        onAddJournalEntry={vi.fn()}
        onUpdateJournalEntry={vi.fn()}
        onDeleteJournalEntry={vi.fn()}
      />
    );

    const list = screen.getByRole('list', { name: /journal entries/i });
    const [cardA, cardB] = within(list).getAllByRole('listitem');

    // Start editing Entry A
    await user.click(within(cardA).getByRole('button', { name: 'Edit' }));
    expect(within(cardA).getByRole('textbox', { name: /edit journal entry/i })).toBeInTheDocument();

    // Confirming delete on Entry B closes editing on Entry A
    await user.click(within(cardB).getByRole('button', { name: 'Delete' }));
    expect(
      within(cardA).queryByRole('textbox', { name: /edit journal entry/i })
    ).not.toBeInTheDocument();
    expect(within(cardB).getByRole('button', { name: 'Confirm delete' })).toBeInTheDocument();

    // Confirming discard on the orphaned draft closes delete confirmation on Entry B
    await user.click(screen.getByRole('button', { name: /discard deleted entry draft/i }));
    expect(within(cardB).queryByRole('button', { name: 'Confirm delete' })).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /confirm discard deleted entry draft/i })
    ).toBeInTheDocument();

    // Starting edit on Entry A again closes orphan discard confirmation
    await user.click(within(cardA).getByRole('button', { name: 'Edit' }));
    expect(
      screen.queryByRole('button', { name: /confirm discard deleted entry draft/i })
    ).not.toBeInTheDocument();
    expect(within(cardA).getByRole('textbox', { name: /edit journal entry/i })).toBeInTheDocument();
  });

  it('inserts starter template HTML on empty composer, confirms before replacing unsaved text, and persists templateId on save', async () => {
    const user = userEvent.setup();
    const onSaveNewDraft = vi.fn();
    const onClearNewDraft = vi.fn();
    const onAdd = vi.fn((input) =>
      ok({
        id: 'j-template',
        contentHtml: input.contentHtml,
        plainText: 'Filled template',
        createdAt: '2026-12-29T14:00:00.000Z',
        updatedAt: '2026-12-29T14:00:00.000Z',
        date: '2026-12-29',
        templateId: input.templateId ?? null,
      })
    );

    render(
      <JournalSection
        journalState={createEmptyJournalState()}
        moodState={createEmptyMoodState()}
        stressState={createEmptyStressState()}
        migraineState={createEmptyMigraineState()}
        onAddJournalEntry={onAdd}
        onUpdateJournalEntry={vi.fn()}
        onDeleteJournalEntry={vi.fn()}
        onSaveNewDraft={onSaveNewDraft}
        onClearNewDraft={onClearNewDraft}
      />
    );

    const select = screen.getByLabelText(/template/i);
    const editor = screen.getByRole('textbox', { name: /new journal entry/i });

    // Selecting a starter template on an empty composer inserts its starterHtml immediately
    await user.selectOptions(select, 'cbt-thought-record');
    expect(select).toHaveValue('cbt-thought-record');
    expect(editor.innerHTML).toContain('<strong>Situation:</strong>');
    expect(onSaveNewDraft).toHaveBeenCalledWith(
      expect.stringContaining('<strong>Situation:</strong>'),
      'cbt-thought-record',
      true
    );

    // Selecting another template when composer has unsaved text prompts for confirmation
    await user.selectOptions(select, 'stoic-reflection');
    expect(screen.getByText(/replace unsaved text with stoic reflection\?/i)).toBeInTheDocument();
    // Cancelling preserves existing text and previous templateId
    await user.click(screen.getByRole('button', { name: /^cancel$/i }));
    expect(select).toHaveValue('cbt-thought-record');
    expect(editor.innerHTML).toContain('<strong>Situation:</strong>');

    // Confirming replaces composer content and updates templateId
    await user.selectOptions(select, 'stoic-reflection');
    await user.click(screen.getByRole('button', { name: /^replace$/i }));
    expect(select).toHaveValue('stoic-reflection');
    expect(editor.innerHTML).toContain('What is within my control right now?');

    // Saving persists the selected templateId and resets composer + template selector
    await user.click(screen.getByRole('button', { name: /add journal entry/i }));
    expect(onAdd).toHaveBeenCalledWith({
      contentHtml: expect.stringContaining('What is within my control right now?'),
      templateId: 'stoic-reflection',
    });
    expect(editor.innerHTML).toBe('');
    expect(select).toHaveValue('');
    expect(onClearNewDraft).toHaveBeenCalled();
  });
});
