import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createHabitViaModal as createHabit } from './test/helpers';
import { App } from './App';

// Wednesday 2026-12-09, local noon.
const NOW = new Date(2026, 11, 9, 12, 0, 0);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  window.localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('App trackers and backup end-to-end', () => {
  it('logs real-time moods, recalculates averages on edit/delete, locks score after 15 minutes, keeps notes unrestricted, and persists across reload', async () => {
    const user = userEvent.setup();
    const first = render(<App />);

    // Log 4 — Down and 8 — Focused on Today -> Avg 6.0 / 10
    await user.click(screen.getByRole('button', { name: /4 — Down/i }));
    await user.type(screen.getByLabelText(/optional mood note/i), 'Slow morning');
    await user.click(screen.getByRole('button', { name: /^log mood$/i }));

    await user.click(screen.getByRole('button', { name: /8 — Focused/i }));
    await user.click(screen.getByRole('button', { name: /^log mood$/i }));

    expect(screen.getByTestId('daily-mood-average')).toHaveTextContent(
      'Avg 6.0 / 10 (2 check-ins)'
    );
    expect(screen.getByTestId('mood-trend-tooltip')).toHaveTextContent(
      /Avg mood 6\.0 \/ 10 \(2 check-ins\)/
    );

    // Edit first entry score within 15 minutes from 4 -> 6 => average becomes 7.0
    const list = screen.getByRole('list', { name: /mood entries for selected day/i });
    const cards = within(list).getAllByRole('listitem');
    await user.click(within(cards[0]).getByRole('button', { name: /edit mood score/i }));
    await user.selectOptions(within(cards[0]).getByLabelText(/updated mood score/i), '6');
    await user.click(within(cards[0]).getByRole('button', { name: /save mood score/i }));
    expect(screen.getByTestId('daily-mood-average')).toHaveTextContent(
      'Avg 7.0 / 10 (2 check-ins)'
    );

    // Navigating to yesterday blocks new retrospective mood logging
    await user.click(screen.getByRole('button', { name: /prev/i }));
    expect(screen.queryByRole('button', { name: /^log mood$/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('mood-realtime-notice')).toBeInTheDocument();

    // Advance 16 minutes and reload -> entries persist, scores locked, notes and delete remain enabled
    first.unmount();
    vi.setSystemTime(new Date(NOW.getTime() + 16 * 60 * 1000));
    render(<App />);

    const reloadedList = screen.getByRole('list', { name: /mood entries for selected day/i });
    const reloadedCards = within(reloadedList).getAllByRole('listitem');
    expect(reloadedCards).toHaveLength(2);
    expect(within(reloadedCards[0]).getByText('Slow morning')).toBeInTheDocument();
    expect(
      within(reloadedCards[0]).getByRole('button', { name: /edit mood score/i })
    ).toBeDisabled();

    // Edit note after lock
    await user.click(within(reloadedCards[0]).getByRole('button', { name: /edit note/i }));
    const noteField = within(reloadedCards[0]).getByLabelText(/mood entry note/i);
    await user.clear(noteField);
    await user.type(noteField, 'Updated after lock');
    await user.click(within(reloadedCards[0]).getByRole('button', { name: /save note/i }));
    expect(within(reloadedCards[0]).getByText('Updated after lock')).toBeInTheDocument();

    // Delete first entry after lock -> average recalculates to 8.0
    await user.click(within(reloadedCards[0]).getByRole('button', { name: /delete mood entry/i }));
    expect(screen.getByTestId('daily-mood-average')).toHaveTextContent('Avg 8.0 / 10 (1 check-in)');
  });

  it('auto-adds Log Mood habit, syncs read-only slots with recorded/deleted moods without carry-over, and uses earn-only Shields', async () => {
    const user = userEvent.setup();
    const first = render(<App />);

    // Automatically present on load with default target 1, Auto-tracked badge, and disabled slot
    const moodCard = () => screen.getByLabelText('Log Mood progress').closest('li')!;
    expect(screen.getByLabelText('Log Mood progress')).toHaveTextContent('0 / 1');
    expect(within(moodCard()).getByText('Auto-tracked')).toBeInTheDocument();
    expect(within(moodCard()).queryByRole('button', { name: /^skip$/i })).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('group', { name: 'Log Mood slots' })).getByRole('checkbox')
    ).toBeDisabled();

    // Edit Log Mood: Name disabled, no Delete/Pause/End/Schedule; set minimum moods per day to 2
    await user.click(within(moodCard()).getByRole('button', { name: /^edit$/i }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText(/^name$/i)).toBeDisabled();
    expect(within(dialog).queryByRole('button', { name: /^delete$/i })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /pause habit/i })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /end habit/i })).not.toBeInTheDocument();

    const minInput = within(dialog).getByLabelText(/minimum moods per day/i);
    await user.clear(minInput);
    await user.type(minInput, '2');
    await user.click(within(dialog).getByRole('button', { name: /save/i }));
    expect(screen.getByLabelText('Log Mood progress')).toHaveTextContent('0 / 2');

    // Log 3 moods on Today (Dec 9) -> Log Mood caps at 2 / 2
    for (const label of [/6 — Neutral/i, /7 — Content/i, /9 — Energised/i]) {
      await user.click(screen.getByRole('button', { name: label }));
      await user.click(screen.getByRole('button', { name: /^log mood$/i }));
    }
    expect(screen.getByLabelText('Log Mood progress')).toHaveTextContent('2 / 2');
    expect(screen.getByLabelText('Log Mood streak: 1 day')).toHaveTextContent('1d');

    // Delete 1 surplus mood (2 remain) -> stays 2 / 2; delete 1 more -> drops to 1 / 2 and streak clears
    const moodList = () => screen.getByRole('list', { name: /mood entries for selected day/i });
    await user.click(
      within(within(moodList()).getAllByRole('listitem')[2]).getByRole('button', {
        name: /delete mood entry/i,
      })
    );
    expect(screen.getByLabelText('Log Mood progress')).toHaveTextContent('2 / 2');

    await user.click(
      within(within(moodList()).getAllByRole('listitem')[1]).getByRole('button', {
        name: /delete mood entry/i,
      })
    );
    expect(screen.getByLabelText('Log Mood progress')).toHaveTextContent('1 / 2');
    expect(screen.queryByLabelText(/log mood streak/i)).not.toBeInTheDocument();

    // Log 1 mood back to finish Dec 9 (2 / 2, 1d streak)
    await user.click(screen.getByRole('button', { name: /8 — Focused/i }));
    await user.click(screen.getByRole('button', { name: /^log mood$/i }));
    expect(screen.getByLabelText('Log Mood progress')).toHaveTextContent('2 / 2');

    // Advance to Dec 10 (no carry-over from Dec 9 -> 0 / 2, streak carries 1d from Dec 9) and reload
    first.unmount();
    vi.setSystemTime(new Date(2026, 11, 10, 12, 0, 0));
    const second = render(<App />);
    expect(screen.getByLabelText('Log Mood progress')).toHaveTextContent('0 / 2');
    expect(screen.getByLabelText('Log Mood streak: 1 day')).toHaveTextContent('1d');

    // Seed 1 central Shield + miss Dec 10 -> advance to Dec 11 -> Log Mood streak resets to 0 without consuming the Shield
    second.unmount();
    const saved = JSON.parse(window.localStorage.getItem('habit-tracker:v1')!);
    saved.habits.push({
      id: 'water',
      name: 'Water',
      targetPerDay: 1,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      createdAt: '2026-12-06',
    });
    saved.completions['water:2026-12-06'] = [true];
    saved.completions['water:2026-12-07'] = [true];
    saved.completions['water:2026-12-08'] = [true];
    saved.completions['water:2026-12-09'] = [true];
    saved.completions['water:2026-12-10'] = [true];
    window.localStorage.setItem('habit-tracker:v1', JSON.stringify(saved));

    vi.setSystemTime(new Date(2026, 11, 11, 12, 0, 0));
    render(<App />);
    expect(screen.getByTestId('shield-pool')).toHaveTextContent('1 / 8');
    expect(screen.queryByLabelText(/log mood streak/i)).not.toBeInTheDocument();
  });

  it('exposes unique id, non-empty name, and associated labels on every rendered form field across views and modals while preserving persistence', async () => {
    const assertAllDocumentFormFieldsValid = (expectedMinimum: number) => {
      const controls = Array.from(
        document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
          'input, select, textarea'
        )
      );
      expect(controls.length).toBeGreaterThanOrEqual(expectedMinimum);

      const ids = controls.map((control) => control.id);
      expect(ids.every((id) => id.trim().length > 0)).toBe(true);
      expect(new Set(ids).size).toBe(controls.length);

      const labels = Array.from(document.querySelectorAll('label'));
      for (const control of controls) {
        expect(control.name.trim().length).toBeGreaterThan(0);
        expect(control.labels && control.labels.length > 0).toBe(true);
        expect(labels.some((label) => label.htmlFor === control.id)).toBe(true);
      }
    };

    const user = userEvent.setup();
    const first = render(<App />);

    // Create two set-day habits scheduled on Wednesday (2026-12-09)
    await createHabit(user, 'Run', 1, ['Mon', 'Wed', 'Fri']);
    await createHabit(user, 'Cycle', 1, ['Mon', 'Wed', 'Fri']);

    // Log two mood entries on Today
    await user.click(screen.getByRole('button', { name: /6 — Neutral/i }));
    await user.type(screen.getByLabelText(/optional mood note/i), 'First check-in');
    await user.click(screen.getByRole('button', { name: /^log mood$/i }));

    await user.click(screen.getByRole('button', { name: /8 — Focused/i }));
    await user.click(screen.getByRole('button', { name: /^log mood$/i }));

    // Open Move day on both Run and Cycle simultaneously
    const runCard = screen.getByLabelText('Run progress').closest('li')!;
    const cycleCard = screen.getByLabelText('Cycle progress').closest('li')!;
    await user.click(within(runCard).getByRole('button', { name: /move day/i }));
    await user.click(within(cycleCard).getByRole('button', { name: /move day/i }));

    // Open score editor on first mood entry and note editor on second mood entry simultaneously
    const moodCards = within(
      screen.getByRole('list', { name: /mood entries for selected day/i })
    ).getAllByRole('listitem');
    await user.click(within(moodCards[0]).getByRole('button', { name: /edit mood score/i }));
    await user.click(within(moodCards[1]).getByRole('button', { name: /add note/i }));

    // Log Work Stress and Home Stress entries and open simultaneous Work & Home inline editors
    const workPanel = screen.getByRole('region', { name: /work stress tracker/i });
    const homePanel = screen.getByRole('region', { name: /home stress tracker/i });
    await user.click(within(workPanel).getByRole('button', { name: /7 — Strained/i }));
    await user.type(within(workPanel).getByLabelText(/optional work stress note/i), 'Launch prep');
    await user.click(within(workPanel).getByRole('button', { name: /log work stress/i }));

    await user.click(within(homePanel).getByRole('button', { name: /3 — Composed/i }));
    await user.type(within(homePanel).getByLabelText(/optional home stress note/i), 'Quiet house');
    await user.click(within(homePanel).getByRole('button', { name: /log home stress/i }));

    await user.click(within(workPanel).getByRole('button', { name: /edit work stress score/i }));
    await user.click(within(workPanel).getByRole('button', { name: /edit note/i }));
    await user.click(within(homePanel).getByRole('button', { name: /edit home stress score/i }));
    await user.click(within(homePanel).getByRole('button', { name: /edit note/i }));

    // Open Edit modal on Run (standard active habit -> HabitFormModal + CategoryPicker + LifecycleControls)
    await user.click(within(runCard).getByRole('button', { name: /^edit$/i }));

    // Includes heatmap filter + mood controls + 6 stress controls + move-day inputs + modal controls
    assertAllDocumentFormFieldsValid(20);

    // Close Run modal and open Edit modal on built-in Log Mood habit
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /cancel/i }));
    const moodHabitCard = screen.getByLabelText('Log Mood progress').closest('li')!;
    await user.click(within(moodHabitCard).getByRole('button', { name: /^edit$/i }));

    assertAllDocumentFormFieldsValid(17);

    // Close Log Mood modal, open Backup & Restore modal, and verify backup file input passes accessibility checks
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /cancel/i }));
    await user.click(screen.getByRole('button', { name: /^backup$/i }));
    assertAllDocumentFormFieldsValid(13);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^close$/i }));

    // Reload and confirm localStorage persistence remains intact
    first.unmount();
    render(<App />);
    expect(screen.getByLabelText('Run progress')).toBeInTheDocument();
    expect(screen.getByLabelText('Cycle progress')).toBeInTheDocument();
    expect(screen.getByTestId('daily-mood-average')).toHaveTextContent(
      'Avg 7.0 / 10 (2 check-ins)'
    );
    expect(screen.getByTestId('daily-work-stress-average')).toHaveTextContent(
      'Avg 7.0 / 10 (1 check-in)'
    );
    expect(screen.getByTestId('daily-home-stress-average')).toHaveTextContent(
      'Avg 3.0 / 10 (1 check-in)'
    );
  });

  it('logs Work and Home stress independently in real time, enforces 15-minute score lock while keeping notes editable, updates 30-day trend strips, and persists across reload', async () => {
    const user = userEvent.setup();
    const first = render(<App />);

    const workPanel = () => screen.getByRole('region', { name: /work stress tracker/i });
    const homePanel = () => screen.getByRole('region', { name: /home stress tracker/i });

    // Log two Work Stress entries (4 and 8 -> avg 6.0, mid) and one Home Stress entry (2 -> avg 2.0, low)
    await user.click(within(workPanel()).getByRole('button', { name: /4 — Engaged/i }));
    await user.type(
      within(workPanel()).getByLabelText(/optional work stress note/i),
      'Morning standup'
    );
    await user.click(within(workPanel()).getByRole('button', { name: /log work stress/i }));

    await user.click(within(workPanel()).getByRole('button', { name: /8 — Taxed/i }));
    await user.click(within(workPanel()).getByRole('button', { name: /log work stress/i }));

    await user.click(within(homePanel()).getByRole('button', { name: /2 — Unhurried/i }));
    await user.type(
      within(homePanel()).getByLabelText(/optional home stress note/i),
      'Quiet morning coffee'
    );
    await user.click(within(homePanel()).getByRole('button', { name: /log home stress/i }));

    expect(screen.getByTestId('daily-work-stress-average')).toHaveTextContent(
      'Avg 6.0 / 10 (2 check-ins)'
    );
    expect(screen.getByTestId('daily-home-stress-average')).toHaveTextContent(
      'Avg 2.0 / 10 (1 check-in)'
    );
    expect(
      document.querySelector<HTMLElement>('[data-work-stress-date="2026-12-09"]')
    ).toHaveAttribute('data-work-stress-level', 'mid');
    expect(
      document.querySelector<HTMLElement>('[data-home-stress-date="2026-12-09"]')
    ).toHaveAttribute('data-home-stress-level', 'low');

    // Navigating to yesterday blocks retrospective stress logging
    await user.click(screen.getByRole('button', { name: /prev/i }));
    expect(screen.queryByRole('button', { name: /log work stress/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /log home stress/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('work-stress-realtime-notice')).toBeInTheDocument();
    expect(screen.getByTestId('home-stress-realtime-notice')).toBeInTheDocument();

    // Advance 16 minutes and reload -> entries persist, scores locked, notes and delete remain enabled
    first.unmount();
    vi.setSystemTime(new Date(NOW.getTime() + 16 * 60 * 1000));
    render(<App />);

    const workEntries = within(
      within(workPanel()).getByRole('list', { name: /work stress entries for selected day/i })
    ).getAllByRole('listitem');
    expect(workEntries).toHaveLength(2);
    expect(within(workEntries[0]).getByText('Morning standup')).toBeInTheDocument();
    expect(
      within(workEntries[0]).getByRole('button', { name: /edit work stress score/i })
    ).toBeDisabled();

    // Edit note on locked entry
    await user.click(within(workEntries[0]).getByRole('button', { name: /edit note/i }));
    const noteField = within(workEntries[0]).getByLabelText(/work stress entry note/i);
    await user.clear(noteField);
    await user.type(noteField, 'Updated work note after lock');
    await user.click(within(workEntries[0]).getByRole('button', { name: /save note/i }));
    expect(within(workEntries[0]).getByText('Updated work note after lock')).toBeInTheDocument();

    // Delete first Work Stress entry after lock -> average recalculates to 8.0 (high)
    await user.click(
      within(workEntries[0]).getByRole('button', { name: /delete work stress entry/i })
    );
    expect(screen.getByTestId('daily-work-stress-average')).toHaveTextContent(
      'Avg 8.0 / 10 (1 check-in)'
    );
    expect(
      document.querySelector<HTMLElement>('[data-work-stress-date="2026-12-09"]')
    ).toHaveAttribute('data-work-stress-level', 'high');
    // Home Stress remains unaffected
    expect(screen.getByTestId('daily-home-stress-average')).toHaveTextContent(
      'Avg 2.0 / 10 (1 check-in)'
    );
  });

  it('tracks migraines and Sumatriptan separately with Today/Yesterday toggles, >200mg warning, End Time before End Date, optional endNote, next-day ongoing follow-up, and auto-tracked Log Migraine habit', async () => {
    const user = userEvent.setup();
    const first = render(<App />);

    // Log Migraine is auto-seeded with default target 1 and read-only slot
    const migraineHabitCard = () => screen.getByLabelText('Log Migraine progress').closest('li')!;
    expect(screen.getByLabelText('Log Migraine progress')).toHaveTextContent('0 / 1');
    expect(within(migraineHabitCard()).getByText('Auto-tracked')).toBeInTheDocument();
    expect(
      within(screen.getByRole('group', { name: 'Log Migraine slots' })).getByRole('checkbox')
    ).toBeDisabled();

    const migraineSection = screen.getByRole('region', { name: /^migraine tracker$/i });
    const sumatriptanSection = screen.getByRole('region', {
      name: /sumatriptan medication tracker/i,
    });
    const statusGroup = () =>
      within(migraineSection).getByRole('group', { name: /head and eyestrain status/i });

    // Standalone Sumatriptan recorder: strictly Today (default) and Yesterday buttons, no date picker
    expect(sumatriptanSection.querySelector('input[type="date"]')).toBeNull();
    expect(
      within(within(sumatriptanSection).getByRole('group', { name: /sumatriptan day/i })).getByRole(
        'button',
        { name: 'Today' }
      )
    ).toHaveAttribute('aria-pressed', 'true');

    // Log 100mg + 100mg + 50mg = 250mg for Today (Dec 9) -> > 200mg over-limit red bar, does NOT tick Log Migraine
    for (const [dose, time] of [
      ['100mg', '09:15'],
      ['100mg', '13:30'],
      ['50mg', '18:45'],
    ] as const) {
      await user.click(
        within(
          within(sumatriptanSection).getByRole('group', { name: /sumatriptan dose/i })
        ).getByRole('button', { name: dose })
      );
      fireEvent.change(within(sumatriptanSection).getByLabelText(/time taken/i), {
        target: { value: time },
      });
      await user.click(
        within(sumatriptanSection).getByRole('button', { name: /log sumatriptan/i })
      );
    }

    expect(
      document.querySelector<HTMLElement>('[data-medication-date="2026-12-09"]')
    ).toHaveAttribute('data-medication-level', 'over-limit');
    expect(screen.getByTestId('daily-medication-summary')).toHaveTextContent(
      /250mg.*above 200mg max/i
    );
    expect(screen.getByLabelText('Log Migraine progress')).toHaveTextContent('0 / 1');

    // Log a Yesterday (Dec 8) 50mg Sumatriptan dose using the Yesterday toggle
    await user.click(
      within(within(sumatriptanSection).getByRole('group', { name: /sumatriptan day/i })).getByRole(
        'button',
        { name: 'Yesterday' }
      )
    );
    await user.click(
      within(
        within(sumatriptanSection).getByRole('group', { name: /sumatriptan dose/i })
      ).getByRole('button', { name: '50mg' })
    );
    fireEvent.change(within(sumatriptanSection).getByLabelText(/time taken/i), {
      target: { value: '22:10' },
    });
    await user.click(within(sumatriptanSection).getByRole('button', { name: /log sumatriptan/i }));
    expect(
      document.querySelector<HTMLElement>('[data-medication-date="2026-12-08"]')
    ).toHaveAttribute('data-medication-level', 'normal');

    // Log an ongoing Yes migraine (pain 8) on Today (Dec 9); verify End Date appears after End Time
    await user.click(within(statusGroup()).getByRole('button', { name: 'Yes' }));
    const startInput = within(migraineSection).getByLabelText(/^start time$/i);
    const endTimeInput = within(migraineSection).getByLabelText(/^end time/i);
    const endDateInput = within(migraineSection).getByLabelText(/^end date/i);
    expect(
      Boolean(startInput.compareDocumentPosition(endTimeInput) & Node.DOCUMENT_POSITION_FOLLOWING)
    ).toBe(true);
    expect(
      Boolean(endTimeInput.compareDocumentPosition(endDateInput) & Node.DOCUMENT_POSITION_FOLLOWING)
    ).toBe(true);
    await user.click(within(migraineSection).getByRole('button', { name: /8 — Severe/i }));
    await user.type(
      within(migraineSection).getByLabelText(/migraine note \(optional\)/i),
      'Bright sun glare'
    );
    await user.click(
      within(migraineSection).getByRole('button', { name: /log migraine check-in/i })
    );

    // Log Migraine auto-completes 1/1 and gains 1d streak
    expect(screen.getByLabelText('Log Migraine progress')).toHaveTextContent('1 / 1');
    expect(screen.getByLabelText('Log Migraine streak: 1 day')).toHaveTextContent('1d');

    // Navigate back to Yesterday (Dec 8) and backfill a clear "No" check-in
    await user.click(screen.getByRole('button', { name: /prev/i }));
    await user.click(within(statusGroup()).getByRole('button', { name: 'No' }));
    await user.click(
      within(migraineSection).getByRole('button', { name: /log migraine check-in/i })
    );
    expect(
      document.querySelector<HTMLElement>('[data-migraine-date="2026-12-08"]')
    ).toHaveAttribute('data-migraine-level', 'clear');
    expect(screen.getByLabelText('Log Migraine progress')).toHaveTextContent('1 / 1');

    // Advance calendar to Dec 10 and reload -> next-day automatic prompt fires with End Time before End Date + optional End Note
    first.unmount();
    vi.setSystemTime(new Date(2026, 11, 10, 10, 0, 0));
    render(<App />);

    const prompt = screen.getByTestId('ongoing-migraine-prompt');
    expect(prompt).toHaveTextContent(/when did it end/i);
    fireEvent.change(within(prompt).getByLabelText(/ongoing end time/i), {
      target: { value: '08:30' },
    });
    fireEvent.change(within(prompt).getByLabelText(/ongoing end date/i), {
      target: { value: '2026-12-10' },
    });
    await user.type(within(prompt).getByLabelText(/ongoing end note/i), 'Resolved after sleep');
    await user.click(within(prompt).getByRole('button', { name: /save end time/i }));

    // Overnight resolution reflects Dec 9's pain 8 episode on Dec 10's migraine strip
    expect(
      document.querySelector<HTMLElement>('[data-migraine-date="2026-12-10"]')
    ).toHaveAttribute('data-migraine-level', 'severe');

    // Navigate back to Dec 9 -> both onset note and end note are preserved on the entry
    await user.click(screen.getByRole('button', { name: /prev/i }));
    const migraineSectionAfter = screen.getByRole('region', { name: /migraine tracker/i });
    expect(within(migraineSectionAfter).getByText('Bright sun glare')).toBeInTheDocument();
    expect(
      within(migraineSectionAfter).getByText('End note: Resolved after sleep')
    ).toBeInTheDocument();
  });

  it('exports JSON backup, validates and confirms restore with cancellation, rejects corrupted files, migrates legacy v1 payloads, and persists across reload', async () => {
    const user = userEvent.setup();
    let capturedBlob: Blob | null = null;
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    URL.createObjectURL = vi.fn((blob: Blob | MediaSource) => {
      capturedBlob = blob as Blob;
      return 'blob:app-backup-test';
    });
    URL.revokeObjectURL = vi.fn();

    try {
      const first = render(<App />);

      // Populate habits, completion, mood + note, migraine + Sumatriptan, dark mode, and category grouping
      await createHabit(user, 'Water', 2);
      const waterSlots = within(screen.getByRole('group', { name: 'Water slots' })).getAllByRole(
        'checkbox'
      );
      await user.click(waterSlots[0]);

      await user.click(screen.getByRole('button', { name: /9 — Energised/i }));
      await user.type(screen.getByLabelText(/optional mood note/i), 'Backup test mood');
      await user.click(screen.getByRole('button', { name: /^log mood$/i }));

      const workPanel = screen.getByRole('region', { name: /work stress tracker/i });
      await user.click(within(workPanel).getByRole('button', { name: /6 — Pressured/i }));
      await user.type(
        within(workPanel).getByLabelText(/optional work stress note/i),
        'Backup test stress'
      );
      await user.click(within(workPanel).getByRole('button', { name: /log work stress/i }));

      const migraineSection = screen.getByRole('region', { name: /^migraine tracker$/i });
      await user.click(
        within(
          within(migraineSection).getByRole('group', { name: /head and eyestrain status/i })
        ).getByRole('button', { name: 'No' })
      );
      await user.click(
        within(migraineSection).getByRole('button', { name: /log migraine check-in/i })
      );

      const sumatriptanSection = screen.getByRole('region', {
        name: /sumatriptan medication tracker/i,
      });
      await user.click(
        within(
          within(sumatriptanSection).getByRole('group', { name: /sumatriptan dose/i })
        ).getByRole('button', { name: '50mg' })
      );
      await user.click(
        within(sumatriptanSection).getByRole('button', { name: /log sumatriptan/i })
      );

      await user.click(screen.getByRole('button', { name: /switch to dark mode/i }));
      await user.click(screen.getByRole('button', { name: /group by category/i }));
      expect(document.documentElement.dataset.theme).toBe('dark');

      // Export JSON backup
      await user.click(screen.getByRole('button', { name: /^backup$/i }));
      const backupDialog = () => screen.getByRole('dialog', { name: /backup & restore/i });
      await user.click(within(backupDialog()).getByRole('button', { name: /export json backup/i }));
      expect(within(backupDialog()).getByRole('status')).toHaveTextContent(
        /habit-tracker-backup-2026-12-09\.json/
      );
      expect(capturedBlob).not.toBeNull();

      const exportedText = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(capturedBlob!);
      });
      const exportedObj = JSON.parse(exportedText);
      expect(exportedObj.format).toBe('habit-tracker-backup');
      expect(exportedObj.schemaVersion).toBe(1);
      expect(typeof exportedObj.exportedAt).toBe('string');
      expect(exportedObj.data.preferences).toEqual({ theme: 'dark', groupByCategory: true });
      expect(exportedObj.data.stress.entries).toHaveLength(1);
      expect(exportedObj.data.stress.entries[0]).toMatchObject({
        domain: 'work',
        score: 6,
        note: { text: 'Backup test stress' },
      });

      first.unmount();

      // Clear localStorage to simulate a fresh browser with a different habit
      window.localStorage.clear();
      delete document.documentElement.dataset.theme;
      const second = render(<App />);
      await createHabit(user, 'Temporary', 1);
      expect(screen.getByLabelText('Temporary progress')).toBeInTheDocument();
      expect(screen.queryByLabelText('Water progress')).not.toBeInTheDocument();

      // Open Backup modal and reject malformed JSON without altering Temporary habit
      await user.click(screen.getByRole('button', { name: /^backup$/i }));
      const fileInput = () =>
        within(backupDialog()).getByLabelText(/backup json file/i) as HTMLInputElement;

      await user.upload(
        fileInput(),
        new File(['{not-valid-json'], 'corrupt.json', { type: 'application/json' })
      );
      expect(await within(backupDialog()).findByRole('alert')).toHaveTextContent(/not valid JSON/i);
      expect(
        within(backupDialog()).queryByRole('alertdialog', { name: /confirm restore backup/i })
      ).not.toBeInTheDocument();

      // Upload valid backup -> cancel confirmation -> Temporary habit remains intact
      await user.upload(
        fileInput(),
        new File([exportedText], 'habit-tracker-backup-2026-12-09.json', {
          type: 'application/json',
        })
      );
      const confirmPrompt = await within(backupDialog()).findByRole('alertdialog', {
        name: /confirm restore backup/i,
      });
      expect(confirmPrompt).toHaveTextContent(/overwrite all existing data/i);
      expect(confirmPrompt).toHaveTextContent(/stress entries: 1/i);
      await user.click(within(confirmPrompt).getByRole('button', { name: /cancel/i }));
      expect(
        within(backupDialog()).queryByRole('alertdialog', { name: /confirm restore backup/i })
      ).not.toBeInTheDocument();
      expect(screen.getByLabelText('Temporary progress')).toBeInTheDocument();

      // Upload valid backup again -> confirm restore -> live UI updates immediately
      await user.upload(
        fileInput(),
        new File([exportedText], 'habit-tracker-backup-2026-12-09.json', {
          type: 'application/json',
        })
      );
      const confirmPrompt2 = await within(backupDialog()).findByRole('alertdialog', {
        name: /confirm restore backup/i,
      });
      await user.click(within(confirmPrompt2).getByRole('button', { name: /confirm restore/i }));
      expect(within(backupDialog()).getByRole('status')).toHaveTextContent(/restored/i);
      await user.click(within(backupDialog()).getByRole('button', { name: /^close$/i }));

      expect(screen.queryByLabelText('Temporary progress')).not.toBeInTheDocument();
      expect(screen.getByLabelText('Water progress')).toHaveTextContent('1 / 2');
      expect(screen.getByTestId('daily-mood-average')).toHaveTextContent(
        'Avg 9.0 / 10 (1 check-in)'
      );
      expect(screen.getByTestId('daily-work-stress-average')).toHaveTextContent(
        'Avg 6.0 / 10 (1 check-in)'
      );
      expect(document.documentElement.dataset.theme).toBe('dark');
      expect(screen.getByRole('button', { name: /group by category/i })).toHaveAttribute(
        'aria-pressed',
        'true'
      );

      // Reload confirms restored data persisted across reloads
      second.unmount();
      const third = render(<App />);
      expect(screen.getByLabelText('Water progress')).toHaveTextContent('1 / 2');
      expect(screen.getByTestId('daily-mood-average')).toHaveTextContent(
        'Avg 9.0 / 10 (1 check-in)'
      );
      expect(screen.getByTestId('daily-work-stress-average')).toHaveTextContent(
        'Avg 6.0 / 10 (1 check-in)'
      );
      expect(document.documentElement.dataset.theme).toBe('dark');

      // Import a legacy raw TrackerState v1 payload and confirm historical completions survive
      const legacySnapshot = JSON.stringify({
        version: 1,
        habits: [
          {
            id: 'legacy-read',
            name: 'Read Book',
            targetPerDay: 2,
            weekdays: [0, 1, 2, 3, 4, 5, 6],
            createdAt: '2026-12-01',
          },
        ],
        overrides: {},
        completions: { 'legacy-read:2026-12-09': [true, true] },
      });

      await user.click(screen.getByRole('button', { name: /^backup$/i }));
      await user.upload(
        fileInput(),
        new File([legacySnapshot], 'legacy.json', { type: 'application/json' })
      );
      const legacyConfirm = await within(backupDialog()).findByRole('alertdialog', {
        name: /confirm restore backup/i,
      });
      expect(legacyConfirm).toHaveTextContent(/legacy v1 tracker snapshot/i);
      await user.click(within(legacyConfirm).getByRole('button', { name: /confirm restore/i }));
      await user.click(within(backupDialog()).getByRole('button', { name: /^close$/i }));

      expect(screen.getByLabelText('Read Book progress')).toHaveTextContent('2 / 2');
      expect(screen.queryByLabelText('Water progress')).not.toBeInTheDocument();
      third.unmount();
    } finally {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
      clickSpy.mockRestore();
    }
  });

  it('auto-saves unsaved journal drafts across reload, shows top jump banner, and clears on save', async () => {
    const user = userEvent.setup();
    const first = render(<App />);

    const editor = screen.getByRole('textbox', { name: /new journal entry/i });
    editor.innerHTML = '<p><strong>Remember</strong> this draft</p>';
    fireEvent.input(editor);
    fireEvent.blur(editor);

    // Top-of-page jump banner and inline badge both appear
    expect(screen.getByRole('button', { name: /jump to journal/i })).toBeInTheDocument();
    expect(screen.getAllByText(/unsaved.*draft.*saved locally/i).length).toBeGreaterThanOrEqual(2);

    // Simulate reload/deployment
    first.unmount();
    render(<App />);

    const restoredBanner = screen.getByRole('button', { name: /jump to journal/i });
    await user.click(restoredBanner);
    const restoredEditor = screen.getByRole('textbox', { name: /new journal entry/i });
    expect(restoredEditor.innerHTML).toBe('<p><strong>Remember</strong> this draft</p>');
    expect(restoredEditor).toHaveFocus();

    // Saving entry clears draft banner, badge, and localStorage draft key
    await user.click(screen.getByRole('button', { name: /add journal entry/i }));
    expect(screen.queryByRole('button', { name: /jump to journal/i })).not.toBeInTheDocument();
    expect(window.localStorage.getItem('habit-tracker:journal-draft:v1')).toBeNull();
    expect(screen.getByText('this draft')).toBeInTheDocument();
  });
});
