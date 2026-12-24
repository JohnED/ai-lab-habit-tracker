import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as summaryModule from '../domain/summary';
import {
  DEFAULT_HEATMAP_DAYS,
  MIGRAINE_TREND_DAYS,
  MOOD_TREND_DAYS,
  STRESS_TREND_DAYS,
  UNCATEGORIZED_FILTER_VALUE,
  addHabit,
  categoryFilterValue,
  createEmptyMigraineState,
  createEmptyMoodState,
  createEmptyStressState,
  createEmptyTrackerState,
  endHabit,
  SEEDED_SUMATRIPTAN_ID,
  logMedicationIntake,
  logMigraineEntry,
  logMoodEntry,
  logStressEntry,
  toggleHabitSlot,
  type TrackerState,
} from '../domain/habits';
import { getHeatmapCell as cell, seedWaterAndRun } from '../test/helpers';
import { VisualSummary } from './VisualSummary';

const TODAY = '2026-12-09'; // Wednesday

function seed(): TrackerState {
  let state = seedWaterAndRun('2026-12-07');
  // Mon Dec 7: water 2/4, run 0/1 -> 2/5 (low)
  state = toggleHabitSlot(state, 'water', '2026-12-07', 0);
  state = toggleHabitSlot(state, 'water', '2026-12-07', 1);
  // Tue Dec 8: water 4/4 (run off) -> full
  for (const i of [0, 1, 2, 3]) state = toggleHabitSlot(state, 'water', '2026-12-08', i);
  // Wed Dec 9: water 3/4 + run 0/1 -> 3/5 (mid)
  for (const i of [0, 1, 2]) state = toggleHabitSlot(state, 'water', '2026-12-09', i);
  return state;
}

describe('VisualSummary', () => {
  it('shows the selected day ring counter and 12 weeks of cells inside ARIA rows', () => {
    render(<VisualSummary state={seed()} date={TODAY} today={TODAY} onSelectDate={() => {}} />);
    expect(screen.getByTestId('day-counter')).toHaveTextContent('3 / 5');
    expect(screen.getAllByRole('gridcell')).toHaveLength(DEFAULT_HEATMAP_DAYS);
    expect(screen.getAllByRole('row').length).toBeGreaterThanOrEqual(12);
  });

  it('shades cells by completion ratio bucket, with neutral pre-creation days', () => {
    render(<VisualSummary state={seed()} date={TODAY} today={TODAY} onSelectDate={() => {}} />);
    expect(cell('2026-12-06')).toHaveAttribute('data-level', 'unscheduled');
    expect(cell('2026-12-07')).toHaveAttribute('data-level', 'low');
    expect(cell('2026-12-08')).toHaveAttribute('data-level', 'full');
    expect(cell('2026-12-09')).toHaveAttribute('data-level', 'mid');
    expect(cell('2026-12-08')).toHaveAccessibleName(/4 \/ 4 completed/);
  });

  it('shows exact counts in a tooltip on hover/focus without recomputing heatmap days', () => {
    const spy = vi.spyOn(summaryModule, 'getHeatmapDays');
    render(<VisualSummary state={seed()} date={TODAY} today={TODAY} onSelectDate={() => {}} />);
    const callsAfterMount = spy.mock.calls.length;
    fireEvent.mouseEnter(cell('2026-12-07'));
    expect(screen.getByRole('status')).toHaveTextContent('2 / 5 completed');
    fireEvent.focus(cell('2026-12-06'));
    expect(screen.getByRole('status')).toHaveTextContent(/nothing scheduled/);
    expect(spy.mock.calls.length).toBe(callsAfterMount);
    spy.mockRestore();
  });

  it('filters the heatmap to a single habit', async () => {
    const user = userEvent.setup();
    render(<VisualSummary state={seed()} date={TODAY} today={TODAY} onSelectDate={() => {}} />);
    await user.selectOptions(screen.getByLabelText(/heatmap filter/i), 'run');
    // Run: Tue is a rest day -> neutral; Mon and Wed scheduled but 0 done
    expect(cell('2026-12-08')).toHaveAttribute('data-level', 'unscheduled');
    expect(cell('2026-12-07')).toHaveAttribute('data-level', 'zero');
    expect(cell('2026-12-09')).toHaveAttribute('data-level', 'zero');

    await user.selectOptions(screen.getByLabelText(/heatmap filter/i), 'water');
    expect(cell('2026-12-08')).toHaveAttribute('data-level', 'full');
  });

  it('navigates to a date when a cell is clicked', async () => {
    const onSelectDate = vi.fn();
    render(<VisualSummary state={seed()} date={TODAY} today={TODAY} onSelectDate={onSelectDate} />);
    await userEvent.setup().click(cell('2026-12-07'));
    expect(onSelectDate).toHaveBeenCalledWith('2026-12-07');
  });

  it('filters the heatmap by category and by Uncategorized', async () => {
    let state = createEmptyTrackerState();
    state = addHabit(state, {
      id: 'run',
      name: 'Run',
      targetPerDay: 1,
      weekdays: [1, 3, 5],
      createdAt: '2026-12-07',
      category: 'Fitness',
    });
    state = addHabit(state, {
      id: 'stretch',
      name: 'Stretch',
      targetPerDay: 1,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      createdAt: '2026-12-07',
      category: 'Fitness',
    });
    state = addHabit(state, {
      id: 'water',
      name: 'Water',
      targetPerDay: 2,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      createdAt: '2026-12-07',
    });
    state = toggleHabitSlot(state, 'stretch', '2026-12-08', 0);
    state = toggleHabitSlot(state, 'stretch', '2026-12-09', 0);
    state = toggleHabitSlot(state, 'water', '2026-12-09', 0);
    state = toggleHabitSlot(state, 'water', '2026-12-09', 1);

    const user = userEvent.setup();
    render(<VisualSummary state={state} date={TODAY} today={TODAY} onSelectDate={() => {}} />);

    // Fitness: Tue Dec 8 stretch 1/1 -> full; Wed Dec 9 stretch 1/1 + run 0/1 -> 1/2 (mid)
    await user.selectOptions(
      screen.getByLabelText(/heatmap filter/i),
      categoryFilterValue('Fitness')
    );
    expect(cell('2026-12-08')).toHaveAttribute('data-level', 'full');
    expect(cell('2026-12-09')).toHaveAttribute('data-level', 'mid');

    // Uncategorized: water 2/2 on Dec 9 -> full, 0/2 on Dec 8 -> zero
    await user.selectOptions(screen.getByLabelText(/heatmap filter/i), UNCATEGORIZED_FILTER_VALUE);
    expect(cell('2026-12-09')).toHaveAttribute('data-level', 'full');
    expect(cell('2026-12-08')).toHaveAttribute('data-level', 'zero');
  });

  it('keeps ended habits selectable in heatmap filter with past history intact and ended dates neutral', async () => {
    let state = createEmptyTrackerState();
    state = addHabit(state, {
      id: 'run',
      name: 'Run',
      targetPerDay: 1,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      createdAt: '2026-12-07',
    });
    state = toggleHabitSlot(state, 'run', '2026-12-07', 0);
    state = endHabit(state, 'run', '2026-12-08');

    const user = userEvent.setup();
    render(<VisualSummary state={state} date={TODAY} today={TODAY} onSelectDate={() => {}} />);

    const option = screen.getByRole('option', { name: 'Run (Ended)' });
    expect(option).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/heatmap filter/i), 'run');

    expect(cell('2026-12-07')).toHaveAttribute('data-level', 'full');
    expect(cell('2026-12-08')).toHaveAttribute('data-level', 'unscheduled');
    expect(cell('2026-12-09')).toHaveAttribute('data-level', 'unscheduled');
  });

  it('displays the 30-day daily average mood overview with neutral empty states and date navigation', async () => {
    let moodState = createEmptyMoodState();
    moodState = logMoodEntry(moodState, 4, undefined, new Date(2026, 11, 9, 9, 0, 0), 'm1').state;
    moodState = logMoodEntry(moodState, 8, undefined, new Date(2026, 11, 9, 17, 0, 0), 'm2').state;
    moodState = logMoodEntry(moodState, 3, undefined, new Date(2026, 11, 8, 12, 0, 0), 'm3').state;

    const onSelectDate = vi.fn();
    render(
      <VisualSummary
        state={seed()}
        moodState={moodState}
        date={TODAY}
        today={TODAY}
        onSelectDate={onSelectDate}
      />
    );

    const moodButtons = document.querySelectorAll<HTMLElement>('[data-mood-date]');
    expect(moodButtons).toHaveLength(MOOD_TREND_DAYS);

    const dec7 = document.querySelector<HTMLElement>('[data-mood-date="2026-12-07"]')!;
    const dec8 = document.querySelector<HTMLElement>('[data-mood-date="2026-12-08"]')!;
    const dec9 = document.querySelector<HTMLElement>('[data-mood-date="2026-12-09"]')!;

    expect(dec7).toHaveAttribute('data-mood-level', 'empty');
    expect(dec8).toHaveAttribute('data-mood-level', 'low');
    expect(dec9).toHaveAttribute('data-mood-level', 'mid');
    expect(dec9).toHaveAccessibleName(/Avg mood 6\.0 \/ 10 \(2 check-ins\)/);

    fireEvent.mouseEnter(dec8);
    expect(screen.getByTestId('mood-trend-tooltip')).toHaveTextContent(
      /Avg mood 3\.0 \/ 10 \(1 check-in\)/
    );

    await userEvent.setup().click(dec7);
    expect(onSelectDate).toHaveBeenCalledWith('2026-12-07');
  });

  it('displays independent 30-day Work Stress and Home Stress daily average strips with strain polarity and date navigation', async () => {
    let stressState = createEmptyStressState();
    // Work stress: Dec 8 avg 8.0 (high), Dec 9 avg 6.0 (mid)
    stressState = logStressEntry(
      stressState,
      'work',
      8,
      undefined,
      new Date(2026, 11, 8, 11, 0, 0),
      'w-8'
    ).state;
    stressState = logStressEntry(
      stressState,
      'work',
      4,
      undefined,
      new Date(2026, 11, 9, 9, 0, 0),
      'w-9a'
    ).state;
    stressState = logStressEntry(
      stressState,
      'work',
      8,
      undefined,
      new Date(2026, 11, 9, 16, 0, 0),
      'w-9b'
    ).state;
    // Home stress: Dec 9 avg 2.5 (low), Dec 8 empty
    stressState = logStressEntry(
      stressState,
      'home',
      2,
      undefined,
      new Date(2026, 11, 9, 8, 0, 0),
      'h-9a'
    ).state;
    stressState = logStressEntry(
      stressState,
      'home',
      3,
      undefined,
      new Date(2026, 11, 9, 19, 0, 0),
      'h-9b'
    ).state;

    const onSelectDate = vi.fn();
    render(
      <VisualSummary
        state={seed()}
        stressState={stressState}
        date={TODAY}
        today={TODAY}
        onSelectDate={onSelectDate}
      />
    );

    expect(document.querySelectorAll('[data-work-stress-date]')).toHaveLength(STRESS_TREND_DAYS);
    expect(document.querySelectorAll('[data-home-stress-date]')).toHaveLength(STRESS_TREND_DAYS);

    const workDec7 = document.querySelector<HTMLElement>('[data-work-stress-date="2026-12-07"]')!;
    const workDec8 = document.querySelector<HTMLElement>('[data-work-stress-date="2026-12-08"]')!;
    const workDec9 = document.querySelector<HTMLElement>('[data-work-stress-date="2026-12-09"]')!;
    expect(workDec7).toHaveAttribute('data-work-stress-level', 'empty');
    expect(workDec8).toHaveAttribute('data-work-stress-level', 'high');
    expect(workDec9).toHaveAttribute('data-work-stress-level', 'mid');
    expect(workDec9).toHaveAccessibleName(/Avg work stress 6\.0 \/ 10 \(2 check-ins\)/);

    const homeDec8 = document.querySelector<HTMLElement>('[data-home-stress-date="2026-12-08"]')!;
    const homeDec9 = document.querySelector<HTMLElement>('[data-home-stress-date="2026-12-09"]')!;
    expect(homeDec8).toHaveAttribute('data-home-stress-level', 'empty');
    expect(homeDec9).toHaveAttribute('data-home-stress-level', 'low');
    expect(homeDec9).toHaveAccessibleName(/Avg home stress 2\.5 \/ 10 \(2 check-ins\)/);

    fireEvent.mouseEnter(workDec8);
    expect(screen.getByTestId('work-stress-trend-tooltip')).toHaveTextContent(
      /Avg work stress 8\.0 \/ 10 \(1 check-in\)/
    );
    fireEvent.mouseEnter(homeDec9);
    expect(screen.getByTestId('home-stress-trend-tooltip')).toHaveTextContent(
      /Avg home stress 2\.5 \/ 10 \(2 check-ins\)/
    );

    await userEvent.setup().click(workDec7);
    expect(onSelectDate).toHaveBeenCalledWith('2026-12-07');
  });

  it('displays 30-day migraines & intensity and Sumatriptan strips with clear-day markers, overnight spans, and >200mg warning level', async () => {
    let migraineState = createEmptyMigraineState();
    const now = new Date(2026, 11, 9, 12, 0, 0);
    // Dec 7: clear No day
    migraineState = logMigraineEntry(
      migraineState,
      { date: '2026-12-07', status: 'no' },
      TODAY,
      now,
      'm-7'
    ).state;
    // Dec 8 20:00 -> Dec 9 09:00 overnight pain 8 + standalone 250mg Sumatriptan on Dec 8 (> 200mg)
    migraineState = logMigraineEntry(
      migraineState,
      {
        date: '2026-12-08',
        status: 'yes',
        painScore: 8,
        startTime: '20:00',
        endDate: '2026-12-09',
        endTime: '09:00',
      },
      TODAY,
      now,
      'm-8a'
    ).state;
    migraineState = logMedicationIntake(
      migraineState,
      { medicationId: SEEDED_SUMATRIPTAN_ID, date: '2026-12-08', time: '08:30', doseMg: 50 },
      TODAY,
      now,
      'd-8a'
    ).state;
    migraineState = logMedicationIntake(
      migraineState,
      { medicationId: SEEDED_SUMATRIPTAN_ID, date: '2026-12-08', time: '14:00', doseMg: 100 },
      TODAY,
      now,
      'd-8b'
    ).state;
    migraineState = logMedicationIntake(
      migraineState,
      { medicationId: SEEDED_SUMATRIPTAN_ID, date: '2026-12-08', time: '20:15', doseMg: 100 },
      TODAY,
      now,
      'd-8c'
    ).state;
    // Dec 9: 100mg Sumatriptan (normal)
    migraineState = logMedicationIntake(
      migraineState,
      { medicationId: SEEDED_SUMATRIPTAN_ID, date: '2026-12-09', time: '13:00', doseMg: 100 },
      TODAY,
      now,
      'd-9'
    ).state;

    const onSelectDate = vi.fn();
    render(
      <VisualSummary
        state={seed()}
        migraineState={migraineState}
        date={TODAY}
        today={TODAY}
        onSelectDate={onSelectDate}
      />
    );

    expect(document.querySelectorAll('[data-migraine-date]')).toHaveLength(MIGRAINE_TREND_DAYS);
    expect(document.querySelectorAll('[data-medication-date]')).toHaveLength(MIGRAINE_TREND_DAYS);

    const migDec6 = document.querySelector<HTMLElement>('[data-migraine-date="2026-12-06"]')!;
    const migDec7 = document.querySelector<HTMLElement>('[data-migraine-date="2026-12-07"]')!;
    const migDec8 = document.querySelector<HTMLElement>('[data-migraine-date="2026-12-08"]')!;
    const migDec9 = document.querySelector<HTMLElement>('[data-migraine-date="2026-12-09"]')!;

    expect(migDec6).toHaveAttribute('data-migraine-level', 'empty');
    expect(migDec7).toHaveAttribute('data-migraine-level', 'clear');
    expect(migDec8).toHaveAttribute('data-migraine-level', 'severe');
    expect(migDec9).toHaveAttribute('data-migraine-level', 'severe');

    const medDec7 = document.querySelector<HTMLElement>('[data-medication-date="2026-12-07"]')!;
    const medDec8 = document.querySelector<HTMLElement>('[data-medication-date="2026-12-08"]')!;
    const medDec9 = document.querySelector<HTMLElement>('[data-medication-date="2026-12-09"]')!;

    expect(medDec7).toHaveAttribute('data-medication-level', 'none');
    expect(medDec8).toHaveAttribute('data-medication-level', 'over-limit');
    expect(medDec9).toHaveAttribute('data-medication-level', 'normal');

    fireEvent.mouseEnter(medDec8);
    expect(screen.getByTestId('medication-trend-tooltip')).toHaveTextContent(
      /250mg Sumatriptan.*above 200mg daily max/i
    );

    await userEvent.setup().click(migDec7);
    expect(onSelectDate).toHaveBeenCalledWith('2026-12-07');
  });

  it('assigns unique id, descriptive name, and matching htmlFor label to the heatmap filter select', () => {
    const { container } = render(
      <VisualSummary state={seed()} date={TODAY} today={TODAY} onSelectDate={() => {}} />
    );
    const select = screen.getByLabelText(/heatmap filter/i) as HTMLSelectElement;
    expect(select.id).toBeTruthy();
    expect(select).toHaveAttribute('name', 'heatmap-filter');
    const labels = Array.from(container.querySelectorAll('label'));
    expect(labels.some((label) => label.htmlFor === select.id)).toBe(true);
    expect(select.labels && select.labels.length > 0).toBe(true);
  });
});
