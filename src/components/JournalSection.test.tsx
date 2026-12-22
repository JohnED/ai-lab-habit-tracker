import { render, screen, within } from '@testing-library/react';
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
});
