import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fireEvent } from '@testing-library/react';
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

async function createHabit(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
  count: number,
  days?: string[]
) {
  await user.click(screen.getByRole('button', { name: /new habit/i }));
  const dialog = screen.getByRole('dialog');
  await user.type(within(dialog).getByLabelText(/name/i), name);
  const countInput = within(dialog).getByLabelText(/times per day/i);
  await user.clear(countInput);
  await user.type(countInput, String(count));
  if (days) {
    await user.click(within(dialog).getByLabelText(/specific days/i));
    for (const day of ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']) {
      if (!days.includes(day)) await user.click(within(dialog).getByRole('button', { name: day }));
    }
  }
  await user.click(within(dialog).getByRole('button', { name: /create habit/i }));
}

const scheduledNames = () => {
  const list = screen.queryByRole('list', { name: /scheduled habits/i });
  return list ? within(list).queryAllByText(/^(Drink Water|Run)$/).map((el) => el.textContent) : [];
};

describe('App end-to-end', () => {
  it('renders the application heading and defaults to Today', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: /habit tracker/i })).toBeInTheDocument();
    expect(screen.getByText('Today', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /next/i })).toBeDisabled();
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
    expect(screen.getByTestId('day-counter')).toHaveTextContent('2 / 5');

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
    await user.click(within(screen.getByRole('group', { name: 'Run slots' })).getByRole('checkbox'));

    // Back to Today: Run is skipped and listed off-schedule with its move note.
    await user.click(screen.getByRole('button', { name: /^today$/i }));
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
    await user.selectOptions(screen.getByLabelText(/heatmap filter/i), screen.getByRole('option', { name: 'Run' }));
    const cell = (d: string) => document.querySelector(`[data-date="${d}"]`)!;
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
  });

  it('edits and deletes a habit through the modal', async () => {
    const user = userEvent.setup();
    render(<App />);
    await createHabit(user, 'Drink Water', 2);
    await user.click(screen.getByRole('button', { name: /^edit$/i }));
    const count = within(screen.getByRole('dialog')).getByLabelText(/times per day/i);
    await user.clear(count);
    await user.type(count, '3');
    await user.click(screen.getByRole('button', { name: /save/i }));
    expect(within(screen.getByRole('group', { name: 'Drink Water slots' })).getAllByRole('checkbox')).toHaveLength(3);

    await user.click(screen.getByRole('button', { name: /^edit$/i }));
    await user.click(screen.getByRole('button', { name: /^delete$/i }));
    await user.click(screen.getByRole('button', { name: /confirm delete/i }));
    expect(screen.getByText(/no habits yet/i)).toBeInTheDocument();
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
    expect(within(screen.getByLabelText('Run progress').closest('li')!).getByText('Fitness')).toBeInTheDocument();
    expect(within(screen.getByLabelText('Sketch progress').closest('li')!).getByText('Creative')).toBeInTheDocument();

    // Enable Group by category -> Fitness, Creative, Uncategorized
    await user.click(within(board).getByRole('button', { name: /group by category/i }));
    expect(within(board).getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Fitness',
      'Creative',
      'Uncategorized',
    ]);

    // Complete Sketch -> filter heatmap by Creative -> Today is full
    await user.click(within(screen.getByRole('group', { name: 'Sketch slots' })).getByRole('checkbox'));
    await user.selectOptions(
      screen.getByLabelText(/heatmap filter/i),
      screen.getByRole('option', { name: 'Creative' })
    );
    expect(document.querySelector('[data-date="2026-12-09"]')).toHaveAttribute('data-level', 'full');

    // Reload preserves custom category and persisted grouped view
    first.unmount();
    render(<App />);
    const reloadedBoard = screen.getByRole('region', { name: /day check-off board/i });
    expect(
      within(reloadedBoard).getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    ).toEqual(['Fitness', 'Creative', 'Uncategorized']);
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
        .map((li) => li.textContent?.match(/^(Drink Water|Run)/)?.[0]);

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

    expect(screen.getByText(/nothing scheduled for this day/i)).toBeInTheDocument();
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
});
