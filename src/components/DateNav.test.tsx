import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { addDays, formatDisplayDate, MAX_FUTURE_DAYS } from '../domain/habits';
import { DateNav } from './DateNav';

const TODAY = '2026-12-09';

function Harness({ onNewHabit = () => {} }: { onNewHabit?: () => void }) {
  const [date, setDate] = useState(TODAY);
  return <DateNav date={date} today={TODAY} onChange={setDate} onNewHabit={onNewHabit} />;
}

describe('DateNav', () => {
  it('defaults to Today with Today disabled and Next enabled', () => {
    render(<Harness />);
    expect(screen.getByTestId('selected-date')).toHaveTextContent(formatDisplayDate(TODAY));
    expect(screen.getByText('Today', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /next/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /^today$/i })).toBeDisabled();
  });

  it('navigates back, forward into future days, and returns to Today', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: /prev/i }));
    await user.click(screen.getByRole('button', { name: /prev/i }));
    expect(screen.getByTestId('selected-date')).toHaveTextContent(formatDisplayDate('2026-12-07'));
    expect(screen.getByRole('button', { name: /next/i })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: /next/i }));
    expect(screen.getByTestId('selected-date')).toHaveTextContent(formatDisplayDate('2026-12-08'));

    await user.click(screen.getByRole('button', { name: /^today$/i }));
    expect(screen.getByTestId('selected-date')).toHaveTextContent(formatDisplayDate(TODAY));
    expect(screen.getByRole('button', { name: /^today$/i })).toBeDisabled();

    // Navigate forward to tomorrow
    await user.click(screen.getByRole('button', { name: /next/i }));
    expect(screen.getByTestId('selected-date')).toHaveTextContent(formatDisplayDate('2026-12-10'));
    expect(screen.getByText('Upcoming')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^today$/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /next/i })).toBeEnabled();

    // Return to Today
    await user.click(screen.getByRole('button', { name: /^today$/i }));
    expect(screen.getByTestId('selected-date')).toHaveTextContent(formatDisplayDate(TODAY));
    expect(screen.queryByText('Upcoming')).not.toBeInTheDocument();
  });

  it('disables Next at the 30-day future cap', () => {
    const maxDate = addDays(TODAY, MAX_FUTURE_DAYS);
    render(
      <DateNav
        date={maxDate}
        today={TODAY}
        maxDate={maxDate}
        onChange={() => {}}
        onNewHabit={() => {}}
      />
    );
    expect(screen.getByText('Upcoming')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /next/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^today$/i })).toBeEnabled();
  });

  it('triggers the new-habit action', async () => {
    const onNewHabit = vi.fn();
    render(<Harness onNewHabit={onNewHabit} />);
    await userEvent.setup().click(screen.getByRole('button', { name: /new habit/i }));
    expect(onNewHabit).toHaveBeenCalled();
  });

  it('renders and triggers the theme toggle when provided', async () => {
    const onToggleTheme = vi.fn();
    render(
      <DateNav
        date={TODAY}
        today={TODAY}
        onChange={() => {}}
        onNewHabit={() => {}}
        theme="light"
        onToggleTheme={onToggleTheme}
      />
    );
    const toggle = screen.getByRole('button', { name: /switch to dark mode/i });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await userEvent.setup().click(toggle);
    expect(onToggleTheme).toHaveBeenCalledTimes(1);
  });

  it('displays the central Shield pool count when provided', () => {
    render(
      <DateNav
        date={TODAY}
        today={TODAY}
        shieldCount={3}
        onChange={() => {}}
        onNewHabit={() => {}}
      />
    );
    const shieldPool = screen.getByTestId('shield-pool');
    expect(shieldPool).toHaveTextContent('3 / 8');
    expect(shieldPool).toHaveAttribute('aria-label', '3 of 8 shields available');
  });

  it('renders and triggers the backup action when provided', async () => {
    const onOpenBackup = vi.fn();
    render(
      <DateNav
        date={TODAY}
        today={TODAY}
        onChange={() => {}}
        onNewHabit={() => {}}
        onOpenBackup={onOpenBackup}
      />
    );
    await userEvent.setup().click(screen.getByRole('button', { name: /^backup$/i }));
    expect(onOpenBackup).toHaveBeenCalledTimes(1);
  });
});
