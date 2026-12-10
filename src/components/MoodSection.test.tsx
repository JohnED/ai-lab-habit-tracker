import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MOOD_EDIT_WINDOW_MS,
  MOOD_SCALE,
  createEmptyMoodState,
  logMoodEntry,
  ok,
} from '../domain/habits';
import { MoodSection } from './MoodSection';

const TODAY = '2026-12-09';
const CREATED_AT = new Date(2026, 11, 9, 12, 0, 0);

describe('MoodSection', () => {
  it('renders all 10 curated moods in ascending order with labels, visuals, and descriptions', () => {
    render(
      <MoodSection
        moodState={createEmptyMoodState()}
        date={TODAY}
        today={TODAY}
        nowMs={CREATED_AT.getTime()}
        onLogMood={() => ok({} as never)}
        onUpdateMoodScore={() => ok({} as never)}
        onDeleteMoodEntry={() => {}}
        onSaveMoodNote={() => ok({} as never)}
        onDeleteMoodNote={() => {}}
      />
    );

    const group = screen.getByRole('group', { name: /mood scale 1 to 10/i });
    const buttons = within(group).getAllByRole('button');
    expect(buttons).toHaveLength(10);

    MOOD_SCALE.forEach((mood, index) => {
      expect(buttons[index]).toHaveAccessibleName(
        `${mood.score} — ${mood.label}: ${mood.description}`
      );
      expect(buttons[index]).toHaveTextContent(mood.emoji);
      expect(buttons[index]).toHaveTextContent(String(mood.score));
      expect(buttons[index]).toHaveTextContent(mood.label);
    });
  });

  it('logs a mood on Today and displays daily average from multiple entries', async () => {
    const user = userEvent.setup();
    const onLogMood = vi.fn(() => ok({} as never));

    let state = createEmptyMoodState();
    state = logMoodEntry(state, 4, undefined, new Date(2026, 11, 9, 9, 0, 0), 'm1').state;
    state = logMoodEntry(
      state,
      8,
      'Afternoon clarity',
      new Date(2026, 11, 9, 14, 0, 0),
      'm2'
    ).state;

    render(
      <MoodSection
        moodState={state}
        date={TODAY}
        today={TODAY}
        nowMs={new Date(2026, 11, 9, 14, 5, 0).getTime()}
        onLogMood={onLogMood}
        onUpdateMoodScore={() => ok({} as never)}
        onDeleteMoodEntry={() => {}}
        onSaveMoodNote={() => ok({} as never)}
        onDeleteMoodNote={() => {}}
      />
    );

    expect(screen.getByTestId('daily-mood-average')).toHaveTextContent(
      'Avg 6.0 / 10 (2 check-ins)'
    );

    await user.click(screen.getByRole('button', { name: /9 — Energised/i }));
    await user.type(screen.getByLabelText(/optional mood note/i), 'Great walk');
    await user.click(screen.getByRole('button', { name: /log mood/i }));

    expect(onLogMood).toHaveBeenCalledWith(9, 'Great walk');
  });

  it('blocks retrospective and future mood logging while keeping notes and entry deletion available', () => {
    let state = createEmptyMoodState();
    state = logMoodEntry(state, 6, 'Earlier note', new Date(2026, 11, 8, 12, 0, 0), 'm-past').state;

    const { rerender } = render(
      <MoodSection
        moodState={state}
        date="2026-12-08"
        today={TODAY}
        nowMs={CREATED_AT.getTime()}
        onLogMood={() => ok({} as never)}
        onUpdateMoodScore={() => ok({} as never)}
        onDeleteMoodEntry={() => {}}
        onSaveMoodNote={() => ok({} as never)}
        onDeleteMoodNote={() => {}}
      />
    );

    expect(screen.queryByRole('button', { name: /log mood/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('mood-realtime-notice')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /edit note/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /delete mood entry/i })).toBeEnabled();

    // Future date also blocks mood score logging
    rerender(
      <MoodSection
        moodState={state}
        date="2026-12-10"
        today={TODAY}
        nowMs={CREATED_AT.getTime()}
        onLogMood={() => ok({} as never)}
        onUpdateMoodScore={() => ok({} as never)}
        onDeleteMoodEntry={() => {}}
        onSaveMoodNote={() => ok({} as never)}
        onDeleteMoodNote={() => {}}
      />
    );
    expect(screen.queryByRole('button', { name: /log mood/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('mood-realtime-notice')).toBeInTheDocument();
  });

  it('locks mood score editing after 15 minutes while keeping note editing and entry deletion unlocked', async () => {
    const user = userEvent.setup();
    const onUpdateMoodScore = vi.fn(() => ok({} as never));
    const onSaveMoodNote = vi.fn(() => ok({} as never));
    const onDeleteMoodEntry = vi.fn();

    const state = logMoodEntry(createEmptyMoodState(), 5, undefined, CREATED_AT, 'm1').state;

    const { rerender } = render(
      <MoodSection
        moodState={state}
        date={TODAY}
        today={TODAY}
        nowMs={CREATED_AT.getTime() + 5 * 60 * 1000}
        onLogMood={() => ok({} as never)}
        onUpdateMoodScore={onUpdateMoodScore}
        onDeleteMoodEntry={onDeleteMoodEntry}
        onSaveMoodNote={onSaveMoodNote}
        onDeleteMoodNote={() => {}}
      />
    );

    const editScoreBtn = screen.getByRole('button', { name: /edit mood score/i });
    expect(editScoreBtn).toBeEnabled();
    await user.click(editScoreBtn);
    await user.selectOptions(screen.getByLabelText(/updated mood score/i), '8');
    await user.click(screen.getByRole('button', { name: /save mood score/i }));
    expect(onUpdateMoodScore).toHaveBeenCalledWith('m1', 8);

    // Advance past 15-minute lock
    rerender(
      <MoodSection
        moodState={state}
        date={TODAY}
        today={TODAY}
        nowMs={CREATED_AT.getTime() + MOOD_EDIT_WINDOW_MS}
        onLogMood={() => ok({} as never)}
        onUpdateMoodScore={onUpdateMoodScore}
        onDeleteMoodEntry={onDeleteMoodEntry}
        onSaveMoodNote={onSaveMoodNote}
        onDeleteMoodNote={() => {}}
      />
    );

    expect(screen.getByRole('button', { name: /edit mood score/i })).toBeDisabled();
    expect(screen.getByText('Score locked')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /add note/i }));
    await user.type(screen.getByLabelText(/mood entry note/i), 'Note after lock');
    await user.click(screen.getByRole('button', { name: /save note/i }));
    expect(onSaveMoodNote).toHaveBeenCalledWith('m1', 'Note after lock');

    await user.click(screen.getByRole('button', { name: /delete mood entry/i }));
    expect(onDeleteMoodEntry).toHaveBeenCalledWith('m1');
  });
});
