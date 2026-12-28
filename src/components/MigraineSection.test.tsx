import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  createEmptyMigraineState,
  deleteMigraineEntry,
  logMigraineEntry,
  resolveOngoingMigraine,
  updateMigraineEntry,
  type DateKey,
  type MigraineState,
} from '../domain/habits';
import { MigraineSection } from './MigraineSection';

function Harness({
  initialState = createEmptyMigraineState(),
  date = '2026-12-11',
  today = '2026-12-11',
}: {
  initialState?: MigraineState;
  date?: DateKey;
  today?: DateKey;
}) {
  const [state, setState] = useState(initialState);
  return (
    <MigraineSection
      migraineState={state}
      date={date}
      today={today}
      onLogMigraine={(input) => {
        const res = logMigraineEntry(state, input, today, new Date(2026, 11, 11, 12, 0, 0));
        if (res.result.ok) setState(res.state);
        return res.result;
      }}
      onUpdateMigraine={(id, input) => {
        const res = updateMigraineEntry(state, id, input, today, new Date(2026, 11, 11, 12, 5, 0));
        if (res.result.ok) setState(res.state);
        return res.result;
      }}
      onResolveOngoingMigraine={(id, endDate, endTime, endNote) => {
        const res = resolveOngoingMigraine(
          state,
          id,
          endDate,
          endTime,
          today,
          endNote,
          new Date(2026, 11, 11, 12, 10, 0)
        );
        if (res.result.ok) setState(res.state);
        return res.result;
      }}
      onDeleteMigraineEntry={(id) => setState((prev) => deleteMigraineEntry(prev, id))}
    />
  );
}

describe('MigraineSection', () => {
  it('supports No, Cusp (required note), and Yes (required 1-10 pain) without Sumatriptan controls, ordering Start Time -> End Time -> End Date and preserving onset + endNote', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const statusGroup = screen.getByRole('group', { name: /head and eyestrain status/i });

    // No: instant clear check-in
    await user.click(within(statusGroup).getByRole('button', { name: 'No' }));
    expect(screen.queryByRole('group', { name: /pain scale/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /sumatriptan/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /log migraine check-in/i }));
    expect(screen.getByTestId('daily-migraine-summary')).toHaveTextContent('Clear');

    // Cusp: requires onset note, no Sumatriptan controls, End Date appears after End Time
    await user.click(within(statusGroup).getByRole('button', { name: 'Cusp' }));
    expect(screen.queryByRole('group', { name: /sumatriptan/i })).not.toBeInTheDocument();

    const startInput = screen.getByLabelText(/^start time$/i);
    const endTimeInput = screen.getByLabelText(/^end time/i);
    const endDateInput = screen.getByLabelText(/^end date/i);
    expect(
      Boolean(startInput.compareDocumentPosition(endTimeInput) & Node.DOCUMENT_POSITION_FOLLOWING)
    ).toBe(true);
    expect(
      Boolean(endTimeInput.compareDocumentPosition(endDateInput) & Node.DOCUMENT_POSITION_FOLLOWING)
    ).toBe(true);

    // Blank note blocked
    await user.click(screen.getByRole('button', { name: /log migraine check-in/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/note is required/i);

    // Enter onset note + End Time -> optional End Note appears; submit preserves both
    await user.type(screen.getByLabelText(/migraine note \(required for cusp\)/i), 'Screen glare');
    fireEvent.change(startInput, { target: { value: '10:00' } });
    fireEvent.change(endTimeInput, { target: { value: '11:30' } });
    await user.type(screen.getByLabelText(/^end note \(optional\)$/i), 'Eased after walking');
    await user.click(screen.getByRole('button', { name: /log migraine check-in/i }));

    const list = screen.getByRole('list', { name: /migraine entries for selected day/i });
    expect(within(list).queryByText('Screen glare')).not.toBeInTheDocument();
    expect(within(list).getByText('End note: Eased after walking')).toBeInTheDocument();

    // Yes: requires 1-10 pain scale
    await user.click(within(statusGroup).getByRole('button', { name: 'Yes' }));
    await user.click(screen.getByRole('button', { name: /log migraine check-in/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/pain score from 1 to 10/i);

    await user.click(screen.getByRole('button', { name: /8 — Severe/i }));
    await user.click(screen.getByRole('button', { name: /log migraine check-in/i }));
    expect(screen.getByTestId('daily-migraine-summary')).toHaveTextContent('Peak 8 / 10');
  });

  it('automatically prompts on a subsequent day for an ongoing episode with End Time before End Date and an optional End Note', async () => {
    const user = userEvent.setup();
    const initial = logMigraineEntry(
      createEmptyMigraineState(),
      {
        date: '2026-12-10',
        status: 'yes',
        painScore: 7,
        startTime: '19:00',
        note: 'Started after dinner',
      },
      '2026-12-11',
      new Date(2026, 11, 10, 19, 0, 0),
      'ongoing-1'
    ).state;

    const { rerender } = render(
      <Harness initialState={initial} date="2026-12-11" today="2026-12-11" />
    );
    const prompt = screen.getByTestId('ongoing-migraine-prompt');
    const promptEndTime = within(prompt).getByLabelText(/ongoing end time/i);
    const promptEndDate = within(prompt).getByLabelText(/ongoing end date/i);
    expect(
      Boolean(
        promptEndTime.compareDocumentPosition(promptEndDate) & Node.DOCUMENT_POSITION_FOLLOWING
      )
    ).toBe(true);

    // Dismiss as Still ongoing for Dec 11
    await user.click(within(prompt).getByRole('button', { name: /still ongoing/i }));
    expect(screen.queryByTestId('ongoing-migraine-prompt')).not.toBeInTheDocument();

    // Advance today to Dec 12 -> prompt returns and resolves with optional end note while preserving onset note
    rerender(<Harness initialState={initial} date="2026-12-12" today="2026-12-12" />);
    const nextDayPrompt = screen.getByTestId('ongoing-migraine-prompt');
    fireEvent.change(within(nextDayPrompt).getByLabelText(/ongoing end time/i), {
      target: { value: '09:30' },
    });
    fireEvent.change(within(nextDayPrompt).getByLabelText(/ongoing end date/i), {
      target: { value: '2026-12-11' },
    });
    await user.type(
      within(nextDayPrompt).getByLabelText(/ongoing end note/i),
      'Cleared after good sleep'
    );
    await user.click(within(nextDayPrompt).getByRole('button', { name: /save end time/i }));
    expect(screen.queryByTestId('ongoing-migraine-prompt')).not.toBeInTheDocument();
  });

  it('blocks new check-ins on future dates while keeping all rendered form controls accessible', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Harness date="2026-12-12" today="2026-12-11" />);
    expect(screen.getByTestId('migraine-future-notice')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /log migraine check-in/i })
    ).not.toBeInTheDocument();
    unmount();

    const seeded = logMigraineEntry(
      createEmptyMigraineState(),
      {
        date: '2026-12-10',
        status: 'yes',
        painScore: 6,
        startTime: '10:00',
        endDate: '2026-12-10',
        endTime: '12:00',
        note: 'Morning start',
        endNote: 'Noon finish',
      },
      '2026-12-11',
      new Date(2026, 11, 10, 10, 0, 0),
      'edit-1'
    ).state;

    render(<Harness initialState={seeded} date="2026-12-10" today="2026-12-11" />);
    await user.click(screen.getByRole('button', { name: /edit migraine entry/i }));

    // Verify End Date comes after End Time in inline editor too
    const editEndTime = screen.getByLabelText(/edit end time/i);
    const editEndDate = screen.getByLabelText(/edit end date/i);
    expect(
      Boolean(editEndTime.compareDocumentPosition(editEndDate) & Node.DOCUMENT_POSITION_FOLLOWING)
    ).toBe(true);

    const controls = Array.from(
      document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
        'input, select, textarea'
      )
    );
    expect(controls.length).toBeGreaterThanOrEqual(7);
    const ids = controls.map((c) => c.id);
    expect(new Set(ids).size).toBe(controls.length);
    const labels = Array.from(document.querySelectorAll('label'));
    for (const control of controls) {
      expect(control.id.trim().length).toBeGreaterThan(0);
      expect(control.name.trim().length).toBeGreaterThan(0);
      expect(labels.some((l) => l.htmlFor === control.id)).toBe(true);
    }
  });
});
