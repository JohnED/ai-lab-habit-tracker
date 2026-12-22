import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import {
  addHabit,
  createEmptyTrackerState,
  endHabit,
  ensureMigraineHabit,
  ensureMoodHabit,
  pauseHabit,
  type DateKey,
} from '../domain/habits';
import { useHabitTracker } from '../hooks/useHabitTracker';
import { useBooleanPreference } from '../hooks/usePreference';
import { GROUP_BY_CATEGORY_KEY } from '../storage/preferences';
import { getScheduledNames, seedWaterAndRun, stateStorage } from '../test/helpers';
import { DayBoard } from './DayBoard';

beforeEach(() => {
  window.localStorage.clear();
});

function Harness({
  initialDate,
  storage,
}: {
  initialDate: DateKey;
  storage: ReturnType<typeof stateStorage>;
}) {
  const tracker = useHabitTracker(storage);
  const [grouped, toggleGrouped] = useBooleanPreference(GROUP_BY_CATEGORY_KEY, false);
  const [date, setDate] = useState(initialDate);
  return (
    <>
      <input aria-label="harness date" value={date} onChange={(e) => setDate(e.target.value)} />
      <DayBoard
        state={tracker.state}
        date={date}
        today={initialDate}
        grouped={grouped}
        onToggleGrouped={toggleGrouped}
        onToggleSlot={tracker.toggleHabitSlot}
        onAddExtraSlot={tracker.addExtraSlot}
        onReschedule={tracker.rescheduleOccurrence}
        onSkip={tracker.skipOccurrence}
        onUnskip={tracker.unskipOccurrence}
        onAddBonus={tracker.addBonusOccurrence}
        onRemoveBonus={tracker.removeAddedOccurrence}
        onEdit={() => {}}
        onReorder={tracker.reorderHabit}
        onRestart={(id) => tracker.restartHabit(id, initialDate)}
      />
    </>
  );
}

function renderBoard(date: DateKey) {
  const storage = stateStorage(seedWaterAndRun());
  render(<Harness initialDate={date} storage={storage} />);
  const goTo = (d: DateKey) =>
    fireEvent.change(screen.getByLabelText('harness date'), { target: { value: d } });
  return { user: userEvent.setup(), goTo };
}

const scheduledNames = () => getScheduledNames(/^(Water|Run)$/);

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
    expect(
      within(screen.getByRole('group', { name: 'Run slots' })).getAllByRole('checkbox')
    ).toHaveLength(1);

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
    const storage = stateStorage(state);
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
      within(screen.getByRole('list', { name: 'Uncategorized scheduled habits' })).getByText(
        'Water'
      )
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
    render(<Harness initialDate="2026-12-09" storage={stateStorage(state)} />);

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
    let state = seedWaterAndRun();
    state = pauseHabit(state, 'water', '2026-12-09', '2026-12-20').state;
    state = endHabit(state, 'run', '2026-12-09');

    const user = userEvent.setup();
    render(<Harness initialDate="2026-12-09" storage={stateStorage(state)} />);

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
    expect(
      screen.getByRole('button', { name: /paused & ended habits \(1\)/i })
    ).toBeInTheDocument();

    // Restart Run -> back on scheduled board and inactive drawer disappears
    await user.click(screen.getByRole('button', { name: 'Restart Run' }));
    expect(scheduledNames()).toEqual(['Water', 'Run']);
    expect(
      screen.queryByRole('button', { name: /paused & ended habits/i })
    ).not.toBeInTheDocument();
  });

  it('displays a habit note on its card when present and omits it when absent', () => {
    let state = createEmptyTrackerState();
    state = addHabit(state, {
      id: 'water',
      name: 'Water',
      targetPerDay: 2,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      createdAt: '2026-12-01',
      note: 'Keep bottle on desk',
    });
    state = addHabit(state, {
      id: 'run',
      name: 'Run',
      targetPerDay: 1,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      createdAt: '2026-12-01',
    });

    render(<Harness initialDate="2026-12-09" storage={stateStorage(state)} />);
    const waterCard = screen.getByLabelText('Water progress').closest('li')!;
    const runCard = screen.getByLabelText('Run progress').closest('li')!;
    expect(within(waterCard).getByText('Keep bottle on desk')).toBeInTheDocument();
    expect(runCard.querySelector('p')).toBeNull();
  });

  it('renders plan-only mode on future dates with disabled slots while allowing move and bonus-day planning', async () => {
    const { user, goTo } = renderBoard('2026-12-09'); // Wednesday (today)
    goTo('2026-12-10'); // Thursday (future): Water scheduled, Run off-schedule

    expect(screen.getByRole('status')).toHaveTextContent(/planning ahead/i);

    const waterSlots = within(screen.getByRole('group', { name: 'Water slots' })).getAllByRole(
      'checkbox'
    );
    for (const slot of waterSlots) {
      expect(slot).toBeDisabled();
    }
    await user.click(waterSlots[0]);
    expect(screen.getByLabelText('Water progress')).toHaveTextContent('0 / 4');

    // Add Run as a bonus occurrence on Thursday
    await user.click(screen.getByRole('button', { name: /off-schedule habits \(1\)/i }));
    await user.click(screen.getByRole('button', { name: /add run for this day/i }));
    expect(scheduledNames()).toEqual(['Water', 'Run']);
    expect(
      within(screen.getByRole('group', { name: 'Run slots' })).getByRole('checkbox')
    ).toBeDisabled();

    // Move Water from Thursday to a future day? Water is daily, so move Friday's Run instead:
    goTo('2026-12-11'); // Friday (future): Water & Run scheduled
    const runRow = screen.getByLabelText('Run progress').closest('li')!;
    await user.click(within(runRow).getByRole('button', { name: /move day/i }));
    fireEvent.change(within(runRow).getByLabelText(/move .* to/i), {
      target: { value: '2026-12-12' }, // Saturday (off-schedule)
    });
    await user.click(within(runRow).getByRole('button', { name: /^move$/i }));
    expect(scheduledNames()).toEqual(['Water']);

    goTo('2026-12-12');
    expect(scheduledNames()).toEqual(['Water', 'Run']);
    expect(screen.getByText('Moved')).toBeInTheDocument();
  });

  it('shows a streak badge when a habit has an active streak and a Shielded badge on protected missed days', () => {
    let state = createEmptyTrackerState();
    state = addHabit(state, {
      id: 'water',
      name: 'Water',
      targetPerDay: 1,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      createdAt: '2026-12-04',
    });
    // Complete Dec 4..7 -> 2 milestones (1 Shield earned, 4-day streak); miss Dec 8 -> Shield-protected on Dec 9
    state = {
      ...state,
      completions: {
        'water:2026-12-04': [true],
        'water:2026-12-05': [true],
        'water:2026-12-06': [true],
        'water:2026-12-07': [true],
      },
    };

    render(<Harness initialDate="2026-12-09" storage={stateStorage(state)} />);
    expect(screen.getByLabelText('Water streak: 4 days')).toHaveTextContent('4d');
    expect(screen.queryByText(/shielded/i)).not.toBeInTheDocument();

    // Navigate back to Dec 8 (the missed day) -> shows Shielded badge
    fireEvent.change(screen.getByLabelText('harness date'), { target: { value: '2026-12-08' } });
    expect(screen.getByText(/shielded/i)).toBeInTheDocument();
  });

  it('shows Skip instead of Move day on everyday habits, keeps Move day on set-day habits, and supports skipping & restoring in original position', async () => {
    const { user, goTo } = renderBoard('2026-12-09'); // Wed: Water (daily), Run (Mon/Wed/Fri)
    const waterCard = screen.getByLabelText('Water progress').closest('li')!;
    const runCard = screen.getByLabelText('Run progress').closest('li')!;

    // Everyday habit shows Skip (no Move day); set-day habit shows Move day (no Skip)
    expect(within(waterCard).getByRole('button', { name: /^skip$/i })).toBeInTheDocument();
    expect(within(waterCard).queryByRole('button', { name: /move day/i })).not.toBeInTheDocument();
    expect(within(runCard).getByRole('button', { name: /move day/i })).toBeInTheDocument();
    expect(within(runCard).queryByRole('button', { name: /^skip$/i })).not.toBeInTheDocument();

    // Skip Water -> moves from main board to collapsible Skipped drawer (not Off-schedule)
    await user.click(within(waterCard).getByRole('button', { name: /^skip$/i }));
    await user.click(within(waterCard).getByRole('button', { name: /confirm skip/i }));

    expect(scheduledNames()).toEqual(['Run']);
    expect(screen.queryByRole('button', { name: /off-schedule habits/i })).not.toBeInTheDocument();

    // Next day (Thu Dec 10): Water appears in its original position automatically
    goTo('2026-12-10');
    expect(scheduledNames()).toEqual(['Water']);

    // Back to Dec 9: open Skipped drawer and Restore Water -> returns to index 0 (before Run)
    goTo('2026-12-09');
    await user.click(screen.getByRole('button', { name: /skipped \(1\)/i }));
    const skippedList = screen.getByRole('list', { name: 'Skipped habits' });
    expect(within(skippedList).getByText('Water')).toBeInTheDocument();
    await user.click(within(skippedList).getByRole('button', { name: 'Restore Water' }));

    expect(scheduledNames()).toEqual(['Water', 'Run']);
    expect(screen.queryByRole('button', { name: /skipped \(/i })).not.toBeInTheDocument();
  });

  it('renders built-in Mood Habit with Auto-tracked badge, disabled read-only slots, and no Skip or Move day controls', async () => {
    const user = userEvent.setup();
    let state = ensureMoodHabit(createEmptyTrackerState(), '2026-12-09');
    state = addHabit(state, {
      id: 'water',
      name: 'Water',
      targetPerDay: 1,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      createdAt: '2026-12-09',
    });

    render(<Harness initialDate="2026-12-09" storage={stateStorage(state)} />);
    const moodCard = screen.getByLabelText('Log Mood progress').closest('li')!;

    expect(within(moodCard).getByText('Auto-tracked')).toBeInTheDocument();
    expect(within(moodCard).queryByRole('button', { name: /^skip$/i })).not.toBeInTheDocument();
    expect(within(moodCard).queryByRole('button', { name: /move day/i })).not.toBeInTheDocument();
    expect(within(moodCard).getByRole('button', { name: /^edit$/i })).toBeEnabled();
    expect(within(moodCard).getByRole('button', { name: /move log mood later/i })).toBeEnabled();

    const moodSlot = within(screen.getByRole('group', { name: 'Log Mood slots' })).getByRole(
      'checkbox'
    );
    expect(moodSlot).toBeDisabled();
    expect(moodSlot).toHaveAttribute('aria-readonly', 'true');
    await user.click(moodSlot);
    expect(screen.getByLabelText('Log Mood progress')).toHaveTextContent('0 / 1');
  });

  it('renders built-in Migraine Habit with Auto-tracked badge, disabled read-only slots, and excludes it from off-schedule', async () => {
    const user = userEvent.setup();
    let state = ensureMigraineHabit(createEmptyTrackerState(), '2026-12-09');
    state = addHabit(state, {
      id: 'water',
      name: 'Water',
      targetPerDay: 1,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      createdAt: '2026-12-09',
    });

    render(<Harness initialDate="2026-12-09" storage={stateStorage(state)} />);
    const migraineCard = screen.getByLabelText('Log Migraine progress').closest('li')!;

    expect(within(migraineCard).getByText('Auto-tracked')).toBeInTheDocument();
    expect(within(migraineCard).queryByRole('button', { name: /^skip$/i })).not.toBeInTheDocument();
    expect(
      within(migraineCard).queryByRole('button', { name: /move day/i })
    ).not.toBeInTheDocument();
    expect(within(migraineCard).getByRole('button', { name: /^edit$/i })).toBeEnabled();

    const migraineSlot = within(
      screen.getByRole('group', { name: 'Log Migraine slots' })
    ).getByRole('checkbox');
    expect(migraineSlot).toBeDisabled();
    expect(migraineSlot).toHaveAttribute('aria-readonly', 'true');
    await user.click(migraineSlot);
    expect(screen.getByLabelText('Log Migraine progress')).toHaveTextContent('0 / 1');

    // On a date prior to creation, Log Migraine must not appear in Off-schedule habits
    fireEvent.change(screen.getByLabelText('harness date'), { target: { value: '2026-12-08' } });
    expect(screen.getByRole('button', { name: /off-schedule habits \(1\)/i })).toBeInTheDocument();
  });

  it('assigns distinct id, descriptive name, and matching htmlFor labels when multiple cards open Move day simultaneously', async () => {
    let state = createEmptyTrackerState();
    state = addHabit(state, {
      id: 'run',
      name: 'Run',
      targetPerDay: 1,
      weekdays: [1, 3, 5],
      createdAt: '2026-12-01',
    });
    state = addHabit(state, {
      id: 'lift',
      name: 'Lift',
      targetPerDay: 1,
      weekdays: [1, 3, 5],
      createdAt: '2026-12-01',
    });

    const user = userEvent.setup();
    render(<Harness initialDate="2026-12-09" storage={stateStorage(state)} />);

    const runCard = screen.getByLabelText('Run progress').closest('li')!;
    const liftCard = screen.getByLabelText('Lift progress').closest('li')!;
    await user.click(within(runCard).getByRole('button', { name: /move day/i }));
    await user.click(within(liftCard).getByRole('button', { name: /move day/i }));

    const board = screen.getByRole('region', { name: /day check-off board/i });
    const inputs = Array.from(board.querySelectorAll<HTMLInputElement>('input[type="date"]'));
    expect(inputs).toHaveLength(2);

    const ids = inputs.map((input) => input.id);
    expect(ids.every((id) => id.length > 0)).toBe(true);
    expect(new Set(ids).size).toBe(2);
    expect(ids[0]).toContain('run');
    expect(ids[1]).toContain('lift');
    expect(inputs[0]).toHaveAttribute('name', 'move-target-date-run');
    expect(inputs[1]).toHaveAttribute('name', 'move-target-date-lift');

    const labels = Array.from(board.querySelectorAll('label'));
    for (const input of inputs) {
      expect(input.labels && input.labels.length > 0).toBe(true);
      expect(labels.some((label) => label.htmlFor === input.id)).toBe(true);
    }
  });

  it('adds ad hoc single-day extra slots via dashed + on standard cards and omits + on built-in habits', async () => {
    let state = ensureMoodHabit(seedWaterAndRun(), '2026-12-09');
    state = ensureMigraineHabit(state, '2026-12-09');
    const storage = stateStorage(state);
    const user = userEvent.setup();
    render(<Harness initialDate="2026-12-09" storage={storage} />);

    const waterCard = screen.getByLabelText('Water progress').closest('li')!;
    expect(within(waterCard).getByLabelText('Water progress')).toHaveTextContent('0 / 4');
    await user.click(within(waterCard).getByRole('button', { name: /add extra time for water/i }));
    expect(within(waterCard).getByLabelText('Water progress')).toHaveTextContent('0 / 5');
    expect(within(waterCard).queryByRole('button', { name: /remove|−/i })).not.toBeInTheDocument();

    // Other dates remain unaffected
    fireEvent.change(screen.getByLabelText('harness date'), { target: { value: '2026-12-10' } });
    const waterTomorrow = screen.getByLabelText('Water progress').closest('li')!;
    expect(within(waterTomorrow).getByLabelText('Water progress')).toHaveTextContent('0 / 4');

    // Built-in habits omit dashed + control
    const moodCard = screen.getByLabelText('Log Mood progress').closest('li')!;
    const migraineCard = screen.getByLabelText('Log Migraine progress').closest('li')!;
    expect(within(moodCard).queryByRole('button', { name: /add extra time/i })).toBeNull();
    expect(within(migraineCard).queryByRole('button', { name: /add extra time/i })).toBeNull();
  });
});
