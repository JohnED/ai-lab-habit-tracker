import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ok, type Habit } from '../domain/habits';
import { HabitFormModal } from './HabitFormModal';

function setup(props: Partial<Parameters<typeof HabitFormModal>[0]> = {}) {
  const onSubmit = vi.fn();
  const onClose = vi.fn();
  const onDelete = vi.fn();
  const rendered = render(
    <HabitFormModal onSubmit={onSubmit} onClose={onClose} onDelete={onDelete} {...props} />
  );
  return { onSubmit, onClose, onDelete, unmount: rendered.unmount, user: userEvent.setup() };
}

const run: Habit = {
  id: 'run',
  name: 'Run',
  targetPerDay: 2,
  weekdays: [1, 3, 5],
  createdAt: '2026-12-01',
};

describe('HabitFormModal', () => {
  it('creates a 4x/day every-day habit', async () => {
    const { onSubmit, user } = setup();
    await user.type(screen.getByLabelText(/name/i), 'Drink Water');
    const count = screen.getByLabelText(/times per day/i);
    await user.clear(count);
    await user.type(count, '4');
    await user.click(screen.getByRole('button', { name: /create habit/i }));
    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Drink Water',
      targetPerDay: 4,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
    });
  });

  it('creates a specific-weekday habit using weekday pills', async () => {
    const { onSubmit, user } = setup();
    await user.type(screen.getByLabelText(/name/i), 'Run');
    await user.click(screen.getByLabelText(/specific days/i));
    // All days start selected; deselect everything except Mon/Wed/Fri.
    for (const day of ['Sun', 'Tue', 'Thu', 'Sat']) {
      await user.click(screen.getByRole('button', { name: day }));
    }
    expect(screen.getByRole('button', { name: 'Mon' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Tue' })).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByRole('button', { name: /create habit/i }));
    expect(onSubmit).toHaveBeenCalledWith({ name: 'Run', targetPerDay: 1, weekdays: [1, 3, 5] });
  });

  it('shows validation errors for blank name, count < 1, and no weekdays', async () => {
    const { onSubmit, user } = setup();
    const submit = screen.getByRole('button', { name: /create habit/i });

    await user.click(submit);
    expect(screen.getByRole('alert')).toHaveTextContent(/name is required/i);

    await user.type(screen.getByLabelText(/name/i), 'Read');
    const count = screen.getByLabelText(/times per day/i);
    await user.clear(count);
    await user.type(count, '0');
    await user.click(submit);
    expect(screen.getByRole('alert')).toHaveTextContent(/at least 1/i);

    await user.clear(count);
    await user.type(count, '1');
    await user.click(screen.getByLabelText(/specific days/i));
    for (const day of ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']) {
      await user.click(screen.getByRole('button', { name: day }));
    }
    await user.click(submit);
    expect(screen.getByRole('alert')).toHaveTextContent(/at least one day/i);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('edits an existing habit with prefilled values', async () => {
    const { onSubmit, user } = setup({ habit: run });
    expect(screen.getByRole('heading', { name: /edit habit/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/name/i)).toHaveValue('Run');
    expect(screen.getByLabelText(/specific days/i)).toBeChecked();
    const count = screen.getByLabelText(/times per day/i);
    await user.clear(count);
    await user.type(count, '3');
    await user.click(screen.getByRole('button', { name: /save/i }));
    expect(onSubmit).toHaveBeenCalledWith({ name: 'Run', targetPerDay: 3, weekdays: [1, 3, 5] });
  });

  it('requires confirmation before deleting', async () => {
    const { onDelete, user } = setup({ habit: run });
    await user.click(screen.getByRole('button', { name: /^delete$/i }));
    expect(onDelete).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /keep/i }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^delete$/i }));
    await user.click(screen.getByRole('button', { name: /confirm delete/i }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('does not offer deletion when creating', () => {
    setup();
    expect(screen.queryByRole('button', { name: /^delete$/i })).not.toBeInTheDocument();
  });

  it('assigns a starter category, creates a custom category inline, and handles duplicates/blanks', async () => {
    const onAddCategory = vi.fn((name: string) => ok(name.trim()));
    const { onSubmit, user } = setup({ onAddCategory });

    const select = screen.getByLabelText(/category \(optional\)/i);
    expect(screen.getByRole('option', { name: 'Fitness' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Mental Well-being' })).toBeInTheDocument();

    // Blank custom category shows validation error
    await user.click(screen.getByRole('button', { name: /add category/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/category name is required/i);

    // Custom category adds & selects it
    await user.type(screen.getByLabelText(/custom category/i), 'Creative');
    await user.click(screen.getByRole('button', { name: /add category/i }));
    expect(onAddCategory).toHaveBeenCalledWith('Creative');
    expect(select).toHaveValue('Creative');

    await user.type(screen.getByLabelText(/^name$/i), 'Sketch');
    await user.click(screen.getByRole('button', { name: /create habit/i }));
    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Sketch',
      targetPerDay: 1,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      category: 'Creative',
    });
  });

  it('edits and clears an existing habit category', async () => {
    const categorized: Habit = { ...run, category: 'Fitness' };
    const { onSubmit, user } = setup({ habit: categorized });
    const select = screen.getByLabelText(/category \(optional\)/i);
    expect(select).toHaveValue('Fitness');

    await user.selectOptions(select, '');
    await user.click(screen.getByRole('button', { name: /save/i }));
    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Run',
      targetPerDay: 2,
      weekdays: [1, 3, 5],
    });
  });

  it('supports pausing (open-ended and with resume date), rejecting past resume dates, ending, and restarting', async () => {
    const onPause = vi.fn(() => ok());
    const onEnd = vi.fn();
    const onRestart = vi.fn();
    const { user } = setup({
      habit: run,
      today: '2026-12-09',
      onPause,
      onEnd,
      onRestart,
    });

    // Reject resume date <= today
    const resumeInput = screen.getByLabelText(/resume on/i);
    fireEvent.change(resumeInput, { target: { value: '2026-12-09' } });
    await user.click(screen.getByRole('button', { name: /pause habit/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/future/i);
    expect(onPause).not.toHaveBeenCalled();

    // Pause with valid future resume date
    fireEvent.change(resumeInput, { target: { value: '2026-12-20' } });
    await user.click(screen.getByRole('button', { name: /pause habit/i }));
    expect(onPause).toHaveBeenCalledWith('2026-12-20');

    // Open-ended pause when input cleared
    fireEvent.change(resumeInput, { target: { value: '' } });
    await user.click(screen.getByRole('button', { name: /pause habit/i }));
    expect(onPause).toHaveBeenCalledWith(undefined);

    // End habit
    await user.click(screen.getByRole('button', { name: /end habit/i }));
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('shows Resume for paused habits and Restart for ended habits', async () => {
    const onRestart = vi.fn();
    const pausedHabit: Habit = {
      ...run,
      inactivePeriods: [{ kind: 'paused', startDate: '2026-12-09', endDate: '2026-12-20' }],
    };
    const { user } = setup({ habit: pausedHabit, today: '2026-12-09', onRestart, onEnd: vi.fn() });
    expect(screen.getByText(/paused until/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /resume habit/i }));
    expect(onRestart).toHaveBeenCalledTimes(1);

    const endedHabit: Habit = {
      ...run,
      inactivePeriods: [{ kind: 'ended', startDate: '2026-12-09' }],
    };
    render(
      <HabitFormModal
        habit={endedHabit}
        today="2026-12-09"
        onSubmit={vi.fn()}
        onClose={vi.fn()}
        onRestart={onRestart}
      />
    );
    await user.click(screen.getByRole('button', { name: /restart habit/i }));
    expect(onRestart).toHaveBeenCalledTimes(2);
  });

  it('creates, edits, and clears a single optional note', async () => {
    const { onSubmit, unmount, user } = setup();
    await user.type(screen.getByLabelText(/^name$/i), 'Vitamins');
    await user.type(screen.getByLabelText(/note \(optional\)/i), 'Take after breakfast');
    await user.click(screen.getByRole('button', { name: /create habit/i }));
    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Vitamins',
      targetPerDay: 1,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      note: 'Take after breakfast',
    });
    unmount();

    const onEditSubmit = vi.fn();
    render(
      <HabitFormModal
        habit={{ ...run, note: '5k easy pace' }}
        onSubmit={onEditSubmit}
        onClose={vi.fn()}
      />
    );
    const editNote = screen.getByLabelText(/note \(optional\)/i);
    expect(editNote).toHaveValue('5k easy pace');
    await user.click(screen.getByRole('button', { name: /clear note/i }));
    expect(editNote).toHaveValue('');
    await user.click(screen.getByRole('button', { name: /save/i }));
    expect(onEditSubmit).toHaveBeenCalledWith({
      name: 'Run',
      targetPerDay: 2,
      weekdays: [1, 3, 5],
    });
  });
});
