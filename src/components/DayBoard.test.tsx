import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import {
  addHabit,
  createEmptyTrackerState,
  endHabit,
  pauseHabit,
  type DateKey,
  type TrackerState,
} from '../domain/habits';
import { useHabitTracker } from '../hooks/useHabitTracker';
import { DayBoard, GROUP_BY_CATEGORY_KEY } from './DayBoard';

beforeEach(() => {
  window.localStorage.clear();
});

function memoryStorage(state: TrackerState) {
  const data = new Map([['habit-tracker:v1', JSON.stringify(state)]]);
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

function seed(): TrackerState {
  let state = createEmptyTrackerState();
  state = addHabit(state, {
    id: 'water',
    name: 'Water',
    targetPerDay: 4,
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    createdAt: '2026-12-01',
  });
  state = addHabit(state, {
    id: 'run',
    name: 'Run',
    targetPerDay: 1,
    weekdays: [1, 3, 5], // Mon, Wed, Fri
    createdAt: '2026-12-01',
  });
  return state;
}

function Harness({ initialDate, storage }: { initialDate: DateKey; storage: ReturnType<typeof memoryStorage> }) {
  const tracker = useHabitTracker(storage);
  const [date, setDate] = useState(initialDate);
  return (
    <>
      <input aria-label="harness date" value={date} onChange={(e) => setDate(e.target.value)} />
      <DayBoard
        state={tracker.state}
        date={date}
        today={initialDate}
        onToggle={tracker.toggleSlot}
        onMove={tracker.moveOccurrence}
        onAddBonus={tracker.addBonus}
        onRemoveAdded={tracker.removeAdded}
        onEdit={() => {}}
        onReorder={tracker.reorderHabit}
        onRestart={(id) => tracker.restartHabit(id, initialDate)}
      />
    </>
  );
}

function renderBoard(date: DateKey) {
  const storage = memoryStorage(seed());
  render(<Harness initialDate={date} storage={storage} />);
  const goTo = (d: DateKey) =>
    fireEvent.change(screen.getByLabelText('harness date'), { target: { value: d } });
  return { user: userEvent.setup(), goTo };
}

const scheduledNames = () =>
  within(screen.getByRole('list', { name: /scheduled habits/i }))
    .queryAllByText(/^(Water|Run)$/)
    .map((el) => el.textContent);

describe('DayBoard', () => {
  it('renders N slots per scheduled habit and toggles them with a live counter', async () => {
    const { user } = renderBoard('2026-12-09'); // Wednesday
    expect(scheduledNames()).toEqual(['Water', 'Run']);

    const waterSlots = within(screen.getByRole('group', { name: 'Water slots' })).getAllByRole(
      'checkbox'
    );
    expect(waterSlots).toHaveLength(4);

    await user.click(waterSlots[0]);
    await user.click(waterSlots[1]);
    expect(screen.getByLabelText('Water progress')).toHaveTextContent('2 / 4');
    expect(waterSlots[0]).toHaveAttribute('aria-checked', 'true');

    await user.click(waterSlots[0]);
    expect(screen.getByLabelText('Water progress')).toHaveTextContent('1 / 4');
    expect(waterSlots[0]).toHaveAttribute('aria-checked', 'false');
  });

  it('moves an occurrence forward (Wed -> Thu) and rejects already-scheduled targets', async () => {
    const { user, goTo } = renderBoard('2026-12-09');
    const runRow = screen.getByLabelText('Run progress').closest('li')!;
    await user.click(within(runRow).getByRole('button', { name: /move day/i }));

    const picker = within(runRow).getByLabelText(/move .* to/i);
    fireEvent.change(picker, { target: { value: '2026-12-11' } }); // Friday: already scheduled
    expect(within(runRow).getByRole('alert')).toHaveTextContent(/already scheduled/i);
    expect(within(runRow).getByRole('button', { name: /^move$/i })).toBeDisabled();

    fireEvent.change(picker, { target: { value: '2026-12-10' } });
    await user.click(within(runRow).getByRole('button', { name: /^move$/i }));

    expect(scheduledNames()).toEqual(['Water']);
    await user.click(screen.getByRole('button', { name: /off-schedule habits/i }));
    expect(screen.getByText(/moved to/i)).toBeInTheDocument();

    goTo('2026-12-10'); // Thursday
    expect(scheduledNames()).toEqual(['Water', 'Run']);
    expect(screen.getByText('Moved')).toBeInTheDocument();
  });

  it('moves an occurrence backward (Fri -> Thu)', async () => {
    const { user, goTo } = renderBoard('2026-12-11');
    const runRow = screen.getByLabelText('Run progress').closest('li')!;
    await user.click(within(runRow).getByRole('button', { name: /move day/i }));
    fireEvent.change(within(runRow).getByLabelText(/move .* to/i), {
      target: { value: '2026-12-10' },
    });
    await user.click(within(runRow).getByRole('button', { name: /^move$/i }));
    expect(scheduledNames()).toEqual(['Water']);

    goTo('2026-12-10');
    expect(scheduledNames()).toEqual(['Water', 'Run']);
  });

  it('adds and removes a bonus occurrence from the off-schedule drawer', async () => {
    const { user } = renderBoard('2026-12-12'); // Saturday
    expect(scheduledNames()).toEqual(['Water']);

    await user.click(screen.getByRole('button', { name: /off-schedule habits \(1\)/i }));
    await user.click(screen.getByRole('button', { name: /add run for this day/i }));

    expect(scheduledNames()).toEqual(['Water', 'Run']);
    expect(screen.getByText('Bonus')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Run slots' })).getAllByRole('checkbox')).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: /remove bonus/i }));
    expect(scheduledNames()).toEqual(['Water']);
    expect(screen.getByRole('button', { name: /off-schedule habits \(1\)/i })).toBeInTheDocument();
  });

  it('shows category badges on categorized cards, defaults to ungrouped, and persists the grouping toggle', async () => {
    let state = createEmptyTrackerState();
    state = addHabit(state, {
      id: 'water',
      name: 'Water',
      targetPerDay: 2,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      createdAt: '2026-12-01',
    });
    state = addHabit(state, {
      id: 'meditate',
      name: 'Meditate',
      targetPerDay: 1,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      createdAt: '2026-12-01',
      category: 'Mental Well-being',
    });
    state = addHabit(state, {
      id: 'run',
      name: 'Run',
      targetPerDay: 1,
      weekdays: [1, 3, 5],
      createdAt: '2026-12-01',
      category: 'Fitness',
    });

    const user = userEvent.setup();
    const storage = memoryStorage(state);
    const first = render(<Harness initialDate="2026-12-09" storage={storage} />);

    // Default is ungrouped: no category headings, single scheduled list
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
    expect(screen.getByRole('list', { name: 'Scheduled habits' })).toBeInTheDocument();

    // Category badge shown on categorized cards, omitted on uncategorized
    const runCard = screen.getByLabelText('Run progress').closest('li')!;
    const meditateCard = screen.getByLabelText('Meditate progress').closest('li')!;
    const waterCard = screen.getByLabelText('Water progress').closest('li')!;
    expect(within(runCard).getByText('Fitness')).toBeInTheDocument();
    expect(within(meditateCard).getByText('Mental Well-being')).toBeInTheDocument();
    expect(within(waterCard).queryByText(/uncategorized/i)).not.toBeInTheDocument();

    // Turn on Group by category
    const toggle = screen.getByRole('button', { name: /group by category/i });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(window.localStorage.getItem(GROUP_BY_CATEGORY_KEY)).toBe('true');

    // Fitness -> Mental Well-being -> Uncategorized (Health & Productivity omitted)
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(['Fitness', 'Mental Well-being', 'Uncategorized']);
    expect(
      within(screen.getByRole('list', { name: 'Fitness scheduled habits' })).getByText('Run')
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('list', { name: 'Uncategorized scheduled habits' })).getByText('Water')
    ).toBeInTheDocument();

    // On Tuesday (Dec 8), Run is off-schedule so Fitness heading disappears
    fireEvent.change(screen.getByLabelText('harness date'), { target: { value: '2026-12-08' } });
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Mental Well-being',
      'Uncategorized',
    ]);

    // Remount preserves grouped preference
    first.unmount();
    render(<Harness initialDate="2026-12-09" storage={storage} />);
    expect(screen.getByRole('button', { name: /group by category/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Fitness',
      'Mental Well-being',
      'Uncategorized',
    ]);

    // Turning off returns to ungrouped
    await user.click(screen.getByRole('button', { name: /group by category/i }));
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
    expect(screen.getByRole('list', { name: 'Scheduled habits' })).toBeInTheDocument();
  });

  it('reorders cards via move buttons and drag-and-drop, and scopes drops to category in grouped mode', async () => {
    let state = createEmptyTrackerState();
    state = addHabit(state, {
      id: 'run',
      name: 'Run',
      targetPerDay: 1,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      createdAt: '2026-12-01',
      category: 'Fitness',
    });
    state = addHabit(state, {
      id: 'stretch',
      name: 'Stretch',
      targetPerDay: 1,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      createdAt: '2026-12-01',
      category: 'Fitness',
    });
    state = addHabit(state, {
      id: 'water',
      name: 'Water',
      targetPerDay: 2,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      createdAt: '2026-12-01',
      category: 'Health',
    });

    const user = userEvent.setup();
    render(<Harness initialDate="2026-12-09" storage={memoryStorage(state)} />);

    const listOrder = (list: HTMLElement) =>
      within(list)
        .getAllByRole('listitem')
        .map((li) => li.textContent?.match(/^(Run|Stretch|Water)/)?.[0]);

    const mainList = () => screen.getByRole('list', { name: 'Scheduled habits' });
    expect(listOrder(mainList())).toEqual(['Run', 'Stretch', 'Water']);

    // Boundary controls disabled
    expect(screen.getByRole('button', { name: 'Move Run earlier' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Water later' })).toBeDisabled();

    // Move Water earlier -> [Run, Water, Stretch]
    await user.click(screen.getByRole('button', { name: 'Move Water earlier' }));
    expect(listOrder(mainList())).toEqual(['Run', 'Water', 'Stretch']);

    // Drag Stretch onto Run -> [Stretch, Run, Water]
    const stretchCard = screen.getByLabelText('Stretch progress').closest('li')!;
    const runCard = screen.getByLabelText('Run progress').closest('li')!;
    fireEvent.dragStart(stretchCard);
    fireEvent.dragOver(runCard);
    fireEvent.drop(runCard);
    fireEvent.dragEnd(stretchCard);
    expect(listOrder(mainList())).toEqual(['Stretch', 'Run', 'Water']);

    // Turn on Group by category -> Fitness: [Stretch, Run], Health: [Water]
    await user.click(screen.getByRole('button', { name: /group by category/i }));
    const fitnessList = () => screen.getByRole('list', { name: 'Fitness scheduled habits' });
    const healthList = () => screen.getByRole('list', { name: 'Health scheduled habits' });
    expect(listOrder(fitnessList())).toEqual(['Stretch', 'Run']);
    expect(listOrder(healthList())).toEqual(['Water']);

    // Cross-category drop (Run -> Water) is ignored and categories stay unchanged
    const groupedRun = screen.getByLabelText('Run progress').closest('li')!;
    const groupedWater = screen.getByLabelText('Water progress').closest('li')!;
    fireEvent.dragStart(groupedRun);
    fireEvent.dragOver(groupedWater);
    fireEvent.drop(groupedWater);
    fireEvent.dragEnd(groupedRun);
    expect(listOrder(fitnessList())).toEqual(['Stretch', 'Run']);
    expect(listOrder(healthList())).toEqual(['Water']);

    // Within-category reorder (Run earlier -> [Run, Stretch]) works
    await user.click(screen.getByRole('button', { name: 'Move Run earlier' }));
    expect(listOrder(fitnessList())).toEqual(['Run', 'Stretch']);
  });

  it('displays paused and ended habits in a collapsible drawer and supports quick resume/restart', async () => {
    let state = seed();
    state = pauseHabit(state, 'water', '2026-12-09', '2026-12-20').state;
    state = endHabit(state, 'run', '2026-12-09');

    const user = userEvent.setup();
    render(<Harness initialDate="2026-12-09" storage={memoryStorage(state)} />);

    // Both excluded from scheduled board and active off-schedule drawer
    expect(screen.getByText(/nothing scheduled for this day/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /off-schedule habits/i })).not.toBeInTheDocument();

    // Open Paused & Ended drawer
    await user.click(screen.getByRole('button', { name: /paused & ended habits \(2\)/i }));
    const inactiveList = screen.getByRole('list', { name: /paused and ended habits/i });
    expect(within(inactiveList).getByText(/paused until/i)).toBeInTheDocument();
    expect(within(inactiveList).getByText('Ended')).toBeInTheDocument();

    // Resume Water -> back on scheduled board
    await user.click(within(inactiveList).getByRole('button', { name: 'Resume Water' }));
    expect(scheduledNames()).toEqual(['Water']);
    expect(screen.getByRole('button', { name: /paused & ended habits \(1\)/i })).toBeInTheDocument();

    // Restart Run -> back on scheduled board and inactive drawer disappears
    await user.click(screen.getByRole('button', { name: 'Restart Run' }));
    expect(scheduledNames()).toEqual(['Water', 'Run']);
    expect(screen.queryByRole('button', { name: /paused & ended habits/i })).not.toBeInTheDocument();
  });
});
