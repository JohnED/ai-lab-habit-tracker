import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { formatDisplayDate } from '../domain/habits';
import { DateNav } from './DateNav';

const TODAY = '2026-12-09';

function Harness({ onNewHabit = () => {} }: { onNewHabit?: () => void }) {
  const [date, setDate] = useState(TODAY);
  return <DateNav date={date} today={TODAY} onChange={setDate} onNewHabit={onNewHabit} />;
}

describe('DateNav', () => {
  it('defaults to Today with Next and Today disabled', () => {
    render(<Harness />);
    expect(screen.getByTestId('selected-date')).toHaveTextContent(formatDisplayDate(TODAY));
    expect(screen.getByText('Today', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /next/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^today$/i })).toBeDisabled();
  });

  it('navigates back, forward, and returns to Today without passing it', async () => {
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
    expect(screen.getByRole('button', { name: /next/i })).toBeDisabled();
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
});
