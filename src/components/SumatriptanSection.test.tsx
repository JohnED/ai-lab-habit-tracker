import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createEmptyMigraineState,
  deleteSumatriptanDose,
  logSumatriptanDose,
  updateSumatriptanDose,
  type DateKey,
  type MigraineState,
} from '../domain/habits';
import { SumatriptanSection } from './SumatriptanSection';

const TODAY = '2026-12-11';
const NOW = new Date(2026, 11, 11, 14, 25, 0);

function Harness({
  initialState = createEmptyMigraineState(),
  date = TODAY,
  today = TODAY,
}: {
  initialState?: MigraineState;
  date?: DateKey;
  today?: DateKey;
}) {
  const [state, setState] = useState(initialState);
  return (
    <SumatriptanSection
      migraineState={state}
      date={date}
      onLogSumatriptan={(input) => {
        const res = logSumatriptanDose(state, input, today, NOW);
        if (res.result.ok) setState(res.state);
        return res.result;
      }}
      onUpdateSumatriptan={(id, input) => {
        const res = updateSumatriptanDose(state, id, input, NOW);
        if (res.result.ok) setState(res.state);
        return res.result;
      }}
      onDeleteSumatriptanEntry={(id) => setState((prev) => deleteSumatriptanDose(prev, id))}
    />
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('SumatriptanSection', () => {
  it('defaults to Today and current local time with strictly Today/Yesterday toggles and no editable date picker', async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness />);

    // Strictly Today (default) and Yesterday buttons; zero <input type="date">
    const dayGroup = screen.getByRole('group', { name: /sumatriptan day/i });
    expect(within(dayGroup).getByRole('button', { name: 'Today' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(within(dayGroup).getByRole('button', { name: 'Yesterday' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    expect(container.querySelector('input[type="date"]')).toBeNull();

    // Time defaults to current wall-clock time (14:25) and is editable
    const timeInput = screen.getByLabelText(/time taken/i) as HTMLInputElement;
    expect(timeInput.value).toBe('14:25');

    // Requires choosing 50mg or 100mg
    await user.click(screen.getByRole('button', { name: /log sumatriptan/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/select 50mg or 100mg/i);

    // Log 100mg for Today at edited time 13:10
    fireEvent.change(timeInput, { target: { value: '13:10' } });
    const doseGroup = screen.getByRole('group', { name: /sumatriptan dose/i });
    await user.click(within(doseGroup).getByRole('button', { name: '100mg' }));
    await user.click(screen.getByRole('button', { name: /log sumatriptan/i }));

    expect(screen.getByTestId('daily-medication-summary')).toHaveTextContent('Sumatriptan 100mg');
    const list = screen.getByRole('list', { name: /sumatriptan doses for selected day/i });
    expect(within(list).getByText('13:10')).toBeInTheDocument();
    expect(within(list).getByText('100mg')).toBeInTheDocument();

    // Edit and delete recorded dose with accessible controls
    await user.click(within(list).getByRole('button', { name: /edit sumatriptan dose/i }));
    const controls = Array.from(
      container.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select')
    );
    const ids = controls.map((c) => c.id);
    expect(new Set(ids).size).toBe(controls.length);
    const labels = Array.from(container.querySelectorAll('label'));
    for (const control of controls) {
      expect(control.id.trim().length).toBeGreaterThan(0);
      expect(control.name.trim().length).toBeGreaterThan(0);
      expect(labels.some((l) => l.htmlFor === control.id)).toBe(true);
    }

    await user.selectOptions(within(list).getByLabelText(/edit sumatriptan dose/i), '50');
    fireEvent.change(within(list).getByLabelText(/edit sumatriptan time/i), {
      target: { value: '13:45' },
    });
    await user.click(within(list).getByRole('button', { name: /save sumatriptan dose/i }));
    expect(screen.getByTestId('daily-medication-summary')).toHaveTextContent('Sumatriptan 50mg');

    await user.click(within(list).getByRole('button', { name: /delete sumatriptan dose/i }));
    expect(screen.getByTestId('daily-medication-summary')).toHaveTextContent(
      'No Sumatriptan logged'
    );
  });

  it('stores Yesterday Sumatriptan doses against yesterday local date', async () => {
    const user = userEvent.setup();
    render(<Harness date="2026-12-10" today="2026-12-11" />);

    const dayGroup = screen.getByRole('group', { name: /sumatriptan day/i });
    await user.click(within(dayGroup).getByRole('button', { name: 'Yesterday' }));
    fireEvent.change(screen.getByLabelText(/time taken/i), { target: { value: '22:15' } });
    await user.click(
      within(screen.getByRole('group', { name: /sumatriptan dose/i })).getByRole('button', {
        name: '50mg',
      })
    );
    await user.click(screen.getByRole('button', { name: /log sumatriptan/i }));

    expect(screen.getByTestId('daily-medication-summary')).toHaveTextContent('Sumatriptan 50mg');
    expect(screen.getByText('22:15')).toBeInTheDocument();
  });
});
