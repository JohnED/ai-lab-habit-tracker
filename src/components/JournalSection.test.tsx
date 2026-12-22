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
});
