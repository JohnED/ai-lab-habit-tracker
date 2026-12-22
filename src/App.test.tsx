import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  createHabitViaModal as createHabit,
  getHeatmapCell as cell,
  getScheduledNames,
} from './test/helpers';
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

const scheduledNames = () => getScheduledNames(/^(Drink Water|Run)$/);

describe('App end-to-end', () => {
  it('renders the application heading and defaults to Today', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: /habit tracker/i })).toBeInTheDocument();
    expect(screen.getByText('Today', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /next/i })).toBeEnabled();
    expect(
      within(screen.getByRole('navigation', { name: /date navigation/i })).getByRole('button', {
        name: /^today$/i,
      })
    ).toBeDisabled();
  });

  it('creates habits, checks off, moves, adds bonus, filters, and survives reload', async () => {
    const user = userEvent.setup();
    const first = render(<App />);

    await createHabit(user, 'Drink Water', 4);
    await createHabit(user, 'Run', 1, ['Mon', 'Wed', 'Fri']);
    expect(scheduledNames()).toEqual(['Drink Water', 'Run']);

    // Check off two of four water slots.
    const water = within(screen.getByRole('group', { name: 'Drink Water slots' }));
    await user.click(water.getAllByRole('checkbox')[0]);
    await user.click(water.getAllByRole('checkbox')[1]);
    expect(screen.getByLabelText('Drink Water progress')).toHaveTextContent('2 / 4');
    expect(screen.getByTestId('day-counter')).toHaveTextContent('2 / 7');

    // Move today's Run (Wed) back to yesterday (Tue).
    const runRow = screen.getByLabelText('Run progress').closest('li')!;
    await user.click(within(runRow).getByRole('button', { name: /move day/i }));
    fireEvent.change(within(runRow).getByLabelText(/move .* to/i), {
      target: { value: '2026-12-08' },
    });
    await user.click(within(runRow).getByRole('button', { name: /^move$/i }));
    expect(scheduledNames()).toEqual(['Drink Water']);

    // Yesterday shows Run as moved in (Water was created today, so it is not scheduled).
    await user.click(screen.getByRole('button', { name: /prev/i }));
    expect(scheduledNames()).toEqual(['Run']);
    expect(screen.getByText('Moved')).toBeInTheDocument();
    await user.click(
      within(screen.getByRole('group', { name: 'Run slots' })).getByRole('checkbox')
    );

    // Back to Today: Run is skipped and listed off-schedule with its move note.
    await user.click(
      within(screen.getByRole('navigation', { name: /date navigation/i })).getByRole('button', {
        name: /^today$/i,
      })
    );
    await user.click(screen.getByRole('button', { name: /off-schedule habits/i }));
    expect(screen.getByText(/moved to/i)).toBeInTheDocument();

    // Bonus day on an unscheduled day (Sun Dec 6) via heatmap click navigation.
    await user.click(document.querySelector<HTMLElement>('[data-date="2026-12-06"]')!);
    expect(screen.getByTestId('selected-date')).toHaveTextContent(/Dec 6/);
    // Habits were created today, so nothing is naturally scheduled on Dec 6.
    // The drawer stays open across date changes.
    expect(screen.getByRole('button', { name: /off-schedule habits \(2\)/i })).toHaveAttribute(
      'aria-expanded',
      'true'
    );
    await user.click(screen.getByRole('button', { name: /add run for this day/i }));
    expect(scheduledNames()).toEqual(['Run']);
    expect(screen.getByText('Bonus')).toBeInTheDocument();

    // Filter heatmap to Run: Dec 8 (moved in, done) full, Dec 9 (skipped) neutral.
    await user.selectOptions(
      screen.getByLabelText(/heatmap filter/i),
      screen.getByRole('option', { name: 'Run' })
    );
    expect(cell('2026-12-08')).toHaveAttribute('data-level', 'full');
    expect(cell('2026-12-09')).toHaveAttribute('data-level', 'unscheduled');
    expect(cell('2026-12-06')).toHaveAttribute('data-level', 'zero');
    expect(cell('2026-12-05')).toHaveAttribute('data-level', 'unscheduled');

    // Reload.
    first.unmount();
    render(<App />);
    expect(scheduledNames()).toEqual(['Drink Water']);
    expect(screen.getByLabelText('Drink Water progress')).toHaveTextContent('2 / 4');
    await user.click(screen.getByRole('button', { name: /prev/i }));
    expect(screen.getByLabelText('Run progress')).toHaveTextContent('1 / 1');
  }, 15_000);

  it('edits and deletes a habit through the modal', async () => {
    const user = userEvent.setup();
    render(<App />);
    await createHabit(user, 'Drink Water', 2);
    const waterCard = () => screen.getByLabelText('Drink Water progress').closest('li')!;
    await user.click(within(waterCard()).getByRole('button', { name: /^edit$/i }));
    const count = within(screen.getByRole('dialog')).getByLabelText(/times per day/i);
    await user.clear(count);
    await user.type(count, '3');
    await user.click(screen.getByRole('button', { name: /save/i }));
    expect(
      within(screen.getByRole('group', { name: 'Drink Water slots' })).getAllByRole('checkbox')
    ).toHaveLength(3);

    await user.click(within(waterCard()).getByRole('button', { name: /^edit$/i }));
    await user.click(screen.getByRole('button', { name: /^delete$/i }));
    await user.click(screen.getByRole('button', { name: /confirm delete/i }));
    expect(screen.queryByLabelText('Drink Water progress')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Log Mood progress')).toBeInTheDocument();
  });

  it('creates custom categories, groups habits on the board, filters heatmap by category, and survives reload', async () => {
    const user = userEvent.setup();
    const first = render(<App />);

    // Create a Fitness habit
    await user.click(screen.getByRole('button', { name: /new habit/i }));
    let dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/^name$/i), 'Run');
    await user.selectOptions(within(dialog).getByLabelText(/category \(optional\)/i), 'Fitness');
    await user.click(within(dialog).getByRole('button', { name: /create habit/i }));

    // Create a habit with a new custom category
    await user.click(screen.getByRole('button', { name: /new habit/i }));
    dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/^name$/i), 'Sketch');
    await user.type(within(dialog).getByLabelText(/custom category/i), 'Creative');
    await user.click(within(dialog).getByRole('button', { name: /add category/i }));
    await user.click(within(dialog).getByRole('button', { name: /create habit/i }));

    // Create an uncategorized habit
    await createHabit(user, 'Drink Water', 2);

    // Default is ungrouped with category badges on categorized cards
    const board = screen.getByRole('region', { name: /day check-off board/i });
    expect(within(board).queryAllByRole('heading', { level: 2 })).toHaveLength(0);
    expect(
      within(screen.getByLabelText('Run progress').closest('li')!).getByText('Fitness')
    ).toBeInTheDocument();
    expect(
      within(screen.getByLabelText('Sketch progress').closest('li')!).getByText('Creative')
    ).toBeInTheDocument();

    // Enable Group by category -> Fitness, Mental Well-being (Log Mood), Health (Log Migraine), Creative, Uncategorized
    await user.click(within(board).getByRole('button', { name: /group by category/i }));
    expect(
      within(board)
        .getAllByRole('heading', { level: 2 })
        .map((h) => h.textContent)
    ).toEqual(['Fitness', 'Mental Well-being', 'Health', 'Creative', 'Uncategorized']);

    // Complete Sketch -> filter heatmap by Creative -> Today is full
    await user.click(
      within(screen.getByRole('group', { name: 'Sketch slots' })).getByRole('checkbox')
    );
    await user.selectOptions(
      screen.getByLabelText(/heatmap filter/i),
      screen.getByRole('option', { name: 'Creative' })
    );
    expect(document.querySelector('[data-date="2026-12-09"]')).toHaveAttribute(
      'data-level',
      'full'
    );

    // Reload preserves custom category and persisted grouped view
    first.unmount();
    render(<App />);
    const reloadedBoard = screen.getByRole('region', { name: /day check-off board/i });
    expect(
      within(reloadedBoard)
        .getAllByRole('heading', { level: 2 })
        .map((h) => h.textContent)
    ).toEqual(['Fitness', 'Mental Well-being', 'Health', 'Creative', 'Uncategorized']);
  });

  it('toggles dark mode and persists theme preference across reload', async () => {
    const user = userEvent.setup();
    const first = render(<App />);
    expect(document.documentElement.dataset.theme).toBe('light');

    await user.click(screen.getByRole('button', { name: /switch to dark mode/i }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    first.unmount();

    render(<App />);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByRole('button', { name: /switch to light mode/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('reorders habit cards and remembers their position across reload', async () => {
    const user = userEvent.setup();
    const first = render(<App />);
    await createHabit(user, 'Drink Water', 2);
    await createHabit(user, 'Run', 1);

    const order = () =>
      within(screen.getByRole('list', { name: 'Scheduled habits' }))
        .getAllByRole('listitem')
        .map((li) => li.textContent?.match(/^(Drink Water|Run)/)?.[0])
        .filter(Boolean);

    expect(order()).toEqual(['Drink Water', 'Run']);
    await user.click(screen.getByRole('button', { name: 'Move Run earlier' }));
    expect(order()).toEqual(['Run', 'Drink Water']);

    first.unmount();
    render(<App />);
    expect(order()).toEqual(['Run', 'Drink Water']);
  });

  it('pauses, ends, and restarts habits while preserving history across reload', async () => {
    const user = userEvent.setup();
    const first = render(<App />);

    await createHabit(user, 'Drink Water', 2);
    await createHabit(user, 'Run', 1);

    // Pause Drink Water with a future resume date
    const waterCard = screen.getByLabelText('Drink Water progress').closest('li')!;
    await user.click(within(waterCard).getByRole('button', { name: /^edit$/i }));
    let dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/resume on/i), {
      target: { value: '2026-12-20' },
    });
    await user.click(within(dialog).getByRole('button', { name: /pause habit/i }));

    // End Run
    const runCard = screen.getByLabelText('Run progress').closest('li')!;
    await user.click(within(runCard).getByRole('button', { name: /^edit$/i }));
    dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /end habit/i }));

    expect(screen.queryByLabelText('Drink Water progress')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Run progress')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Log Mood progress')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Drink Water (Paused)' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Run (Ended)' })).toBeInTheDocument();

    // Reload preserves paused and ended states
    first.unmount();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /paused & ended habits \(2\)/i }));
    expect(screen.getByText(/paused until/i)).toBeInTheDocument();
    expect(screen.getByText('Ended')).toBeInTheDocument();

    // Restart Run from drawer
    await user.click(screen.getByRole('button', { name: 'Restart Run' }));
    expect(scheduledNames()).toEqual(['Run']);
  });

  it('creates, edits, and deletes a habit note with persistence across reload', async () => {
    const user = userEvent.setup();
    const first = render(<App />);

    // Create habit without note, then add a note via Edit
    await createHabit(user, 'Run', 1);
    const runCard = () => screen.getByLabelText('Run progress').closest('li')!;
    expect(runCard().querySelector('p')).toBeNull();

    await user.click(within(runCard()).getByRole('button', { name: /^edit$/i }));
    let dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/note \(optional\)/i), '5k easy pace');
    await user.click(within(dialog).getByRole('button', { name: /save/i }));
    expect(within(runCard()).getByText('5k easy pace')).toBeInTheDocument();

    // Reload -> note persists
    first.unmount();
    const second = render(<App />);
    expect(within(runCard()).getByText('5k easy pace')).toBeInTheDocument();

    // Edit note -> replaces previous note
    await user.click(within(runCard()).getByRole('button', { name: /^edit$/i }));
    dialog = screen.getByRole('dialog');
    const noteInput = within(dialog).getByLabelText(/note \(optional\)/i);
    await user.clear(noteInput);
    await user.type(noteInput, 'Trail loop');
    await user.click(within(dialog).getByRole('button', { name: /save/i }));
    expect(within(runCard()).getByText('Trail loop')).toBeInTheDocument();
    expect(within(runCard()).queryByText('5k easy pace')).not.toBeInTheDocument();

    // Delete/clear note -> removed and absent after reload
    await user.click(within(runCard()).getByRole('button', { name: /^edit$/i }));
    dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /clear note/i }));
    await user.click(within(dialog).getByRole('button', { name: /save/i }));
    expect(within(runCard()).queryByText('Trail loop')).not.toBeInTheDocument();

    second.unmount();
    render(<App />);
    expect(runCard().querySelector('p')).toBeNull();
  });

  it('adjusts times per day up and down without altering historic completion records', async () => {
    // Seed a habit created on Dec 7 with target 3 and 3 completions on Dec 8
    window.localStorage.setItem(
      'habit-tracker:v1',
      JSON.stringify({
        version: 1,
        habits: [
          {
            id: 'water',
            name: 'Drink Water',
            targetPerDay: 3,
            weekdays: [0, 1, 2, 3, 4, 5, 6],
            createdAt: '2026-12-07',
          },
        ],
        categories: ['Fitness', 'Mental Well-being', 'Health', 'Productivity'],
        overrides: {},
        completions: {
          'water:2026-12-08': [true, true, true],
        },
      })
    );

    const user = userEvent.setup();
    const first = render(<App />);

    // Decrease target from 3 to 1 on Today (Dec 9)
    const waterCard = () => screen.getByLabelText('Drink Water progress').closest('li')!;
    await user.click(within(waterCard()).getByRole('button', { name: /^edit$/i }));
    let countInput = within(screen.getByRole('dialog')).getByLabelText(/times per day/i);
    await user.clear(countInput);
    await user.type(countInput, '1');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /save/i }));

    // Today shows 1 slot; yesterday (Dec 8) still shows 3 / 3 and full on heatmap
    expect(screen.getByLabelText('Drink Water progress')).toHaveTextContent('0 / 1');
    expect(cell('2026-12-08')).toHaveAttribute('data-level', 'full');
    await user.click(screen.getByRole('button', { name: /prev/i }));
    expect(screen.getByLabelText('Drink Water progress')).toHaveTextContent('3 / 3');

    // Return to Today, increase target to 4, and reload
    await user.click(
      within(screen.getByRole('navigation', { name: /date navigation/i })).getByRole('button', {
        name: /^today$/i,
      })
    );
    await user.click(within(waterCard()).getByRole('button', { name: /^edit$/i }));
    countInput = within(screen.getByRole('dialog')).getByLabelText(/times per day/i);
    await user.clear(countInput);
    await user.type(countInput, '4');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /save/i }));
    expect(screen.getByLabelText('Drink Water progress')).toHaveTextContent('0 / 4');

    first.unmount();
    render(<App />);
    expect(screen.getByLabelText('Drink Water progress')).toHaveTextContent('0 / 4');
    await user.click(screen.getByRole('button', { name: /prev/i }));
    expect(screen.getByLabelText('Drink Water progress')).toHaveTextContent('3 / 3');
  });

  it('views, adds, edits, and moves habits on future dates with persistence and without altering past records', async () => {
    const user = userEvent.setup();
    const first = render(<App />);

    // Create Drink Water on Today (Wed Dec 9) and check off 1 of 2
    await createHabit(user, 'Drink Water', 2);
    await user.click(
      within(screen.getByRole('group', { name: 'Drink Water slots' })).getAllByRole('checkbox')[0]
    );
    expect(screen.getByLabelText('Drink Water progress')).toHaveTextContent('1 / 2');

    // Navigate forward to tomorrow (Thu Dec 10)
    await user.click(screen.getByRole('button', { name: /next/i }));
    expect(screen.getByText('Upcoming')).toBeInTheDocument();
    expect(screen.getByText(/planning ahead/i)).toBeInTheDocument();
    for (const slot of within(
      screen.getByRole('group', { name: 'Drink Water slots' })
    ).getAllByRole('checkbox')) {
      expect(slot).toBeDisabled();
    }

    // Add a new habit on tomorrow (Read, Mon/Thu/Sat so Fri Dec 11 is free for moving)
    await createHabit(user, 'Read', 1, ['Mon', 'Thu', 'Sat']);
    expect(screen.getByLabelText('Read progress')).toHaveTextContent('0 / 1');
    expect(
      within(screen.getByRole('group', { name: 'Read slots' })).getByRole('checkbox')
    ).toBeDisabled();

    // Edit Drink Water's daily target on tomorrow from 2 -> 4
    const waterCard = screen.getByLabelText('Drink Water progress').closest('li')!;
    await user.click(within(waterCard).getByRole('button', { name: /^edit$/i }));
    const countInput = within(screen.getByRole('dialog')).getByLabelText(/times per day/i);
    await user.clear(countInput);
    await user.type(countInput, '4');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /save/i }));
    expect(screen.getByLabelText('Drink Water progress')).toHaveTextContent('0 / 4');

    // Move Read from tomorrow (Thu Dec 10) to Fri Dec 11
    const readCard = screen.getByLabelText('Read progress').closest('li')!;
    await user.click(within(readCard).getByRole('button', { name: /move day/i }));
    fireEvent.change(within(readCard).getByLabelText(/move .* to/i), {
      target: { value: '2026-12-11' },
    });
    await user.click(within(readCard).getByRole('button', { name: /^move$/i }));
    expect(screen.queryByLabelText('Read progress')).not.toBeInTheDocument();

    // Advance to Fri Dec 11 -> Read appears as Moved
    await user.click(screen.getByRole('button', { name: /next/i }));
    expect(screen.getByLabelText('Read progress')).toHaveTextContent('0 / 1');
    expect(screen.getByText('Moved')).toBeInTheDocument();

    // Return to Today (Dec 9) -> Drink Water is still 1 / 2 and Read is not scheduled
    await user.click(
      within(screen.getByRole('navigation', { name: /date navigation/i })).getByRole('button', {
        name: /^today$/i,
      })
    );
    expect(screen.getByLabelText('Drink Water progress')).toHaveTextContent('1 / 2');
    expect(screen.queryByLabelText('Read progress')).not.toBeInTheDocument();

    // Reload preserves all future-day changes in localStorage
    first.unmount();
    render(<App />);
    expect(screen.getByLabelText('Drink Water progress')).toHaveTextContent('1 / 2');
    expect(screen.queryByLabelText('Read progress')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /next/i }));
    expect(screen.getByLabelText('Drink Water progress')).toHaveTextContent('0 / 4');
    expect(screen.queryByLabelText('Read progress')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /next/i }));
    expect(screen.getByLabelText('Read progress')).toHaveTextContent('0 / 1');
    expect(screen.getByText('Moved')).toBeInTheDocument();
  });

  it('earns 1 Shield per 2 qualifying habit milestones, auto-deducts on missed days with persistence, and loses streak badge at 0 Shields', async () => {
    // Seed 2 habits: Read (Mon/Wed) already completed Dec 7 & Dec 9 (1st milestone -> 0 Shields),
    // and Drink Water (daily) completed Dec 8 (1-day streak so far)
    window.localStorage.setItem(
      'habit-tracker:v1',
      JSON.stringify({
        version: 1,
        habits: [
          {
            id: 'water',
            name: 'Drink Water',
            targetPerDay: 1,
            weekdays: [0, 1, 2, 3, 4, 5, 6],
            createdAt: '2026-12-08',
          },
          {
            id: 'read',
            name: 'Read',
            targetPerDay: 1,
            weekdays: [1, 3],
            createdAt: '2026-12-07',
          },
        ],
        categories: ['Fitness', 'Mental Well-being', 'Health', 'Productivity'],
        overrides: {},
        completions: {
          'water:2026-12-08': [true],
          'read:2026-12-07': [true],
          'read:2026-12-09': [true],
        },
      })
    );

    const user = userEvent.setup();
    const first = render(<App />);

    // Today (Dec 9): Read has 1 milestone (0 / 8 shields), Drink Water has 1-day streak carried in
    expect(screen.getByTestId('shield-pool')).toHaveTextContent('0 / 8');
    expect(screen.getByLabelText('Drink Water streak: 1 day')).toHaveTextContent('1d');

    // Complete Drink Water on Today (Dec 9) -> 2nd qualifying milestone -> earns +1 Shield (1 / 8)
    await user.click(
      within(screen.getByRole('group', { name: 'Drink Water slots' })).getByRole('checkbox')
    );
    expect(screen.getByLabelText('Drink Water streak: 2 days')).toHaveTextContent('2d');
    expect(screen.getByTestId('shield-pool')).toHaveTextContent('1 / 8');

    // Advance calendar to Fri Dec 11 (Thu Dec 10 was missed for Drink Water; Read is Mon/Wed only) and reload
    first.unmount();
    vi.setSystemTime(new Date(2026, 11, 11, 12, 0, 0));
    const second = render(<App />);

    // Shield auto-deducted (0 / 8), streak retained at 2 days, and Dec 10 shows Shielded badge
    expect(screen.getByTestId('shield-pool')).toHaveTextContent('0 / 8');
    expect(screen.getByLabelText('Drink Water streak: 2 days')).toHaveTextContent('2d');
    await user.click(screen.getByRole('button', { name: /prev/i }));
    expect(screen.getByText(/shielded/i)).toBeInTheDocument();

    // Advance to Sat Dec 12 (Fri Dec 11 also missed with 0 Shields left) -> streak badge lost
    second.unmount();
    vi.setSystemTime(new Date(2026, 11, 12, 12, 0, 0));
    render(<App />);
    expect(screen.getByTestId('shield-pool')).toHaveTextContent('0 / 8');
    expect(screen.queryByLabelText(/drink water streak/i)).not.toBeInTheDocument();
  });

  it('skips an everyday habit with or without a Shield, restores it to original position with Shield refund, and persists across reload', async () => {
    // Seed Drink Water (daily, 4-day streak Dec 5..8 -> 2 milestones = 1 Shield) and Run (Mon/Wed/Fri)
    window.localStorage.setItem(
      'habit-tracker:v1',
      JSON.stringify({
        version: 1,
        habits: [
          {
            id: 'water',
            name: 'Drink Water',
            targetPerDay: 1,
            weekdays: [0, 1, 2, 3, 4, 5, 6],
            createdAt: '2026-12-05',
          },
          {
            id: 'run',
            name: 'Run',
            targetPerDay: 1,
            weekdays: [1, 3, 5],
            createdAt: '2026-12-09',
          },
        ],
        categories: ['Fitness', 'Mental Well-being', 'Health', 'Productivity'],
        overrides: {},
        completions: {
          'water:2026-12-05': [true],
          'water:2026-12-06': [true],
          'water:2026-12-07': [true],
          'water:2026-12-08': [true],
        },
      })
    );

    const user = userEvent.setup();
    const first = render(<App />);

    expect(scheduledNames()).toEqual(['Drink Water', 'Run']);
    expect(screen.getByTestId('shield-pool')).toHaveTextContent('1 / 8');
    expect(screen.getByLabelText('Drink Water streak: 4 days')).toHaveTextContent('4d');

    // Skip Drink Water WITH Shield -> Shield deducted (0 / 8), moved to Skipped drawer
    const waterCard = screen.getByLabelText('Drink Water progress').closest('li')!;
    await user.click(within(waterCard).getByRole('button', { name: /^skip$/i }));
    await user.click(within(waterCard).getByRole('button', { name: /skip & use shield/i }));

    expect(scheduledNames()).toEqual(['Run']);
    expect(screen.getByTestId('shield-pool')).toHaveTextContent('0 / 8');

    // Reload preserves skipped state and 0 / 8 Shields
    first.unmount();
    render(<App />);
    expect(scheduledNames()).toEqual(['Run']);
    expect(screen.getByTestId('shield-pool')).toHaveTextContent('0 / 8');

    // Open Skipped drawer -> shows Shielded badge; click Restore -> returns to index 0 and refunds Shield
    await user.click(screen.getByRole('button', { name: /skipped \(1\)/i }));
    const skippedList = screen.getByRole('list', { name: 'Skipped habits' });
    expect(within(skippedList).getByText(/shielded/i)).toBeInTheDocument();
    await user.click(within(skippedList).getByRole('button', { name: 'Restore Drink Water' }));

    expect(scheduledNames()).toEqual(['Drink Water', 'Run']);
    expect(screen.getByTestId('shield-pool')).toHaveTextContent('1 / 8');
    expect(screen.getByLabelText('Drink Water streak: 4 days')).toHaveTextContent('4d');

    // Skip Drink Water WITHOUT Shield -> Shield stays 1 / 8, streak resets to 0 on next day
    const restoredWater = screen.getByLabelText('Drink Water progress').closest('li')!;
    await user.click(within(restoredWater).getByRole('button', { name: /^skip$/i }));
    await user.click(within(restoredWater).getByRole('button', { name: /skip without shield/i }));
    expect(screen.getByTestId('shield-pool')).toHaveTextContent('1 / 8');
    await user.click(screen.getByRole('button', { name: /next/i }));
    expect(screen.getByLabelText('Drink Water progress')).toBeInTheDocument();
    expect(screen.queryByLabelText(/drink water streak/i)).not.toBeInTheDocument();
  });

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
});
