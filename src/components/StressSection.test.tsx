import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  STRESS_EDIT_WINDOW_MS,
  STRESS_SCALE,
  createEmptyStressState,
  logStressEntry,
  ok,
} from '../domain/habits';
import { StressSection } from './StressSection';

const TODAY = '2026-12-09';
const CREATED_AT = new Date(2026, 11, 9, 12, 0, 0);

describe('StressSection', () => {
  it('renders independent Work Stress and Home Stress 1-10 scales in ascending order', () => {
    render(
      <StressSection
        stressState={createEmptyStressState()}
        date={TODAY}
        today={TODAY}
        nowMs={CREATED_AT.getTime()}
        onLogStress={() => ok({} as never)}
        onUpdateStressScore={() => ok({} as never)}
        onDeleteStressEntry={() => {}}
        onSaveStressNote={() => ok({} as never)}
        onDeleteStressNote={() => {}}
      />
    );

    const workGroup = screen.getByRole('group', { name: /work stress scale 1 to 10/i });
    const homeGroup = screen.getByRole('group', { name: /home stress scale 1 to 10/i });

    for (const group of [workGroup, homeGroup]) {
      const buttons = within(group).getAllByRole('button');
      expect(buttons).toHaveLength(10);
      STRESS_SCALE.forEach((item, index) => {
        expect(buttons[index]).toHaveAccessibleName(
          `${item.score} — ${item.label}: ${item.description}`
        );
        expect(buttons[index]).toHaveTextContent(item.emoji);
        expect(buttons[index]).toHaveTextContent(String(item.score));
        expect(buttons[index]).toHaveTextContent(item.label);
      });
    }
  });

  it('logs Work and Home stress independently, validates blank selection, and shows independent daily averages', async () => {
    const user = userEvent.setup();
    const onLogStress = vi.fn(() => ok({} as never));

    let state = createEmptyStressState();
    state = logStressEntry(state, 'work', 4, undefined, new Date(2026, 11, 9, 9, 0, 0), 'w1').state;
    state = logStressEntry(
      state,
      'work',
      8,
      'Afternoon escalation',
      new Date(2026, 11, 9, 14, 0, 0),
      'w2'
    ).state;
    state = logStressEntry(
      state,
      'home',
      3,
      'Calm morning',
      new Date(2026, 11, 9, 8, 30, 0),
      'h1'
    ).state;

    render(
      <StressSection
        stressState={state}
        date={TODAY}
        today={TODAY}
        nowMs={new Date(2026, 11, 9, 14, 5, 0).getTime()}
        onLogStress={onLogStress}
        onUpdateStressScore={() => ok({} as never)}
        onDeleteStressEntry={() => {}}
        onSaveStressNote={() => ok({} as never)}
        onDeleteStressNote={() => {}}
      />
    );

    expect(screen.getByTestId('daily-work-stress-average')).toHaveTextContent(
      'Avg 6.0 / 10 (2 check-ins)'
    );
    expect(screen.getByTestId('daily-home-stress-average')).toHaveTextContent(
      'Avg 3.0 / 10 (1 check-in)'
    );

    const workPanel = screen.getByRole('region', { name: /work stress tracker/i });
    const homePanel = screen.getByRole('region', { name: /home stress tracker/i });

    // Submitting without a selected score shows inline validation and does not log.
    await user.click(within(workPanel).getByRole('button', { name: /log work stress/i }));
    expect(within(workPanel).getByRole('alert')).toHaveTextContent(
      /select a work stress score from 1 to 10/i
    );
    expect(onLogStress).not.toHaveBeenCalled();

    // Selecting and logging Work Stress calls onLogStress with 'work'.
    await user.click(within(workPanel).getByRole('button', { name: /7 — Strained/i }));
    await user.type(
      within(workPanel).getByLabelText(/optional work stress note/i),
      'Release freeze'
    );
    await user.click(within(workPanel).getByRole('button', { name: /log work stress/i }));
    expect(onLogStress).toHaveBeenCalledWith('work', 7, 'Release freeze');

    // Selecting and logging Home Stress calls onLogStress with 'home'.
    await user.click(within(homePanel).getByRole('button', { name: /2 — Unhurried/i }));
    await user.type(within(homePanel).getByLabelText(/optional home stress note/i), 'Tea break');
    await user.click(within(homePanel).getByRole('button', { name: /log home stress/i }));
    expect(onLogStress).toHaveBeenCalledWith('home', 2, 'Tea break');
  });

  it('blocks retrospective and future check-in forms while keeping notes and deletion available', () => {
    let state = createEmptyStressState();
    state = logStressEntry(
      state,
      'work',
      6,
      'Yesterday deadline',
      new Date(2026, 11, 8, 15, 0, 0),
      'w-past'
    ).state;

    const { rerender } = render(
      <StressSection
        stressState={state}
        date="2026-12-08"
        today={TODAY}
        nowMs={CREATED_AT.getTime()}
        onLogStress={() => ok({} as never)}
        onUpdateStressScore={() => ok({} as never)}
        onDeleteStressEntry={() => {}}
        onSaveStressNote={() => ok({} as never)}
        onDeleteStressNote={() => {}}
      />
    );

    expect(screen.queryByRole('button', { name: /log work stress/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /log home stress/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('work-stress-realtime-notice')).toBeInTheDocument();
    expect(screen.getByTestId('home-stress-realtime-notice')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /edit note/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /delete work stress entry/i })).toBeEnabled();

    // Future date also blocks new check-ins
    rerender(
      <StressSection
        stressState={state}
        date="2026-12-10"
        today={TODAY}
        nowMs={CREATED_AT.getTime()}
        onLogStress={() => ok({} as never)}
        onUpdateStressScore={() => ok({} as never)}
        onDeleteStressEntry={() => {}}
        onSaveStressNote={() => ok({} as never)}
        onDeleteStressNote={() => {}}
      />
    );
    expect(screen.queryByRole('button', { name: /log work stress/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('work-stress-realtime-notice')).toBeInTheDocument();
    expect(screen.getByTestId('home-stress-realtime-notice')).toBeInTheDocument();
  });

  it('locks stress score editing after 15 minutes while keeping note editing and deletion unlocked', async () => {
    const user = userEvent.setup();
    const onUpdateStressScore = vi.fn(() => ok({} as never));
    const onSaveStressNote = vi.fn(() => ok({} as never));
    const onDeleteStressEntry = vi.fn();

    const state = logStressEntry(
      createEmptyStressState(),
      'home',
      5,
      undefined,
      CREATED_AT,
      'h1'
    ).state;

    const { rerender } = render(
      <StressSection
        stressState={state}
        date={TODAY}
        today={TODAY}
        nowMs={CREATED_AT.getTime() + 5 * 60 * 1000}
        onLogStress={() => ok({} as never)}
        onUpdateStressScore={onUpdateStressScore}
        onDeleteStressEntry={onDeleteStressEntry}
        onSaveStressNote={onSaveStressNote}
        onDeleteStressNote={() => {}}
      />
    );

    const editScoreBtn = screen.getByRole('button', { name: /edit home stress score/i });
    expect(editScoreBtn).toBeEnabled();
    await user.click(editScoreBtn);
    await user.selectOptions(screen.getByLabelText(/updated home stress score/i), '8');
    await user.click(screen.getByRole('button', { name: /save home stress score/i }));
    expect(onUpdateStressScore).toHaveBeenCalledWith('h1', 8);

    // Advance past 15-minute lock
    rerender(
      <StressSection
        stressState={state}
        date={TODAY}
        today={TODAY}
        nowMs={CREATED_AT.getTime() + STRESS_EDIT_WINDOW_MS}
        onLogStress={() => ok({} as never)}
        onUpdateStressScore={onUpdateStressScore}
        onDeleteStressEntry={onDeleteStressEntry}
        onSaveStressNote={onSaveStressNote}
        onDeleteStressNote={() => {}}
      />
    );

    expect(screen.getByRole('button', { name: /edit home stress score/i })).toBeDisabled();
    expect(screen.getByText('Score locked')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /add note/i }));
    await user.type(screen.getByLabelText(/home stress entry note/i), 'Added after lock');
    await user.click(screen.getByRole('button', { name: /save note/i }));
    expect(onSaveStressNote).toHaveBeenCalledWith('h1', 'Added after lock');

    await user.click(screen.getByRole('button', { name: /delete home stress entry/i }));
    expect(onDeleteStressEntry).toHaveBeenCalledWith('h1');
  });

  it('assigns unique ids, descriptive names, and matching labels when Work and Home inline editors are open simultaneously', async () => {
    const user = userEvent.setup();
    let state = createEmptyStressState();
    state = logStressEntry(
      state,
      'work',
      6,
      'Work note',
      new Date(2026, 11, 9, 12, 0, 0),
      'w1'
    ).state;
    state = logStressEntry(
      state,
      'home',
      4,
      'Home note',
      new Date(2026, 11, 9, 12, 2, 0),
      'h1'
    ).state;

    const { container } = render(
      <StressSection
        stressState={state}
        date={TODAY}
        today={TODAY}
        nowMs={new Date(2026, 11, 9, 12, 5, 0).getTime()}
        onLogStress={() => ok({} as never)}
        onUpdateStressScore={() => ok({} as never)}
        onDeleteStressEntry={() => {}}
        onSaveStressNote={() => ok({} as never)}
        onDeleteStressNote={() => {}}
      />
    );

    const workPanel = screen.getByRole('region', { name: /work stress tracker/i });
    const homePanel = screen.getByRole('region', { name: /home stress tracker/i });

    await user.click(within(workPanel).getByRole('button', { name: /edit work stress score/i }));
    await user.click(within(workPanel).getByRole('button', { name: /edit note/i }));
    await user.click(within(homePanel).getByRole('button', { name: /edit home stress score/i }));
    await user.click(within(homePanel).getByRole('button', { name: /edit note/i }));

    const controls = Array.from(
      container.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
        'input, select, textarea'
      )
    );
    expect(controls).toHaveLength(6);

    const ids = controls.map((c) => c.id);
    const names = controls.map((c) => c.name);
    expect(ids.every((id) => id.length > 0)).toBe(true);
    expect(names.every((name) => name.length > 0)).toBe(true);
    expect(new Set(ids).size).toBe(6);
    expect(new Set(names).size).toBe(6);

    const labels = Array.from(container.querySelectorAll('label'));
    for (const control of controls) {
      expect(control.labels && control.labels.length > 0).toBe(true);
      const matchingLabel = labels.find((label) => label.htmlFor === control.id);
      expect(matchingLabel).toBeDefined();
      expect(matchingLabel).toHaveClass('sr-only');
    }
  });
});
