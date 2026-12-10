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

  it('assigns unique per-entry id, descriptive name, and matching sr-only labels across check-in and entry editors', async () => {
    const user = userEvent.setup();
    let state = createEmptyMoodState();
    state = logMoodEntry(state, 5, undefined, new Date(2026, 11, 9, 12, 0, 0), 'm1').state;
    state = logMoodEntry(state, 8, 'Good energy', new Date(2026, 11, 9, 12, 3, 0), 'm2').state;

    const { container } = render(
      <MoodSection
        moodState={state}
        date={TODAY}
        today={TODAY}
        nowMs={new Date(2026, 11, 9, 12, 5, 0).getTime()}
        onLogMood={() => ok({} as never)}
        onUpdateMoodScore={() => ok({} as never)}
        onDeleteMoodEntry={() => {}}
        onSaveMoodNote={() => ok({} as never)}
        onDeleteMoodNote={() => {}}
      />
    );

    const list = screen.getByRole('list', { name: /mood entries for selected day/i });
    const cards = within(list).getAllByRole('listitem');

    // Open score editor on m1 and note editor on m2 simultaneously
    await user.click(within(cards[0]).getByRole('button', { name: /edit mood score/i }));
    await user.click(within(cards[1]).getByRole('button', { name: /edit note/i }));

    const checkinNote = screen.getByLabelText(/optional mood note/i) as HTMLInputElement;
    const scoreSelectM1 = screen.getByLabelText(/updated mood score/i) as HTMLSelectElement;
    const noteInputM2 = screen.getByLabelText(/mood entry note/i) as HTMLInputElement;

    expect(checkinNote).toHaveAttribute('name', 'mood-checkin-note');
    expect(scoreSelectM1).toHaveAttribute('name', 'mood-entry-score-m1');
    expect(noteInputM2).toHaveAttribute('name', 'mood-entry-note-m2');
    expect(scoreSelectM1.id).toContain('m1');
    expect(noteInputM2.id).toContain('m2');

    const controls = [checkinNote, scoreSelectM1, noteInputM2];
    const ids = controls.map((c) => c.id);
    expect(ids.every((id) => id.length > 0)).toBe(true);
    expect(new Set(ids).size).toBe(3);

    const labels = Array.from(container.querySelectorAll('label'));
    for (const control of controls) {
      expect(control.labels && control.labels.length > 0).toBe(true);
      const matchingLabel = labels.find((label) => label.htmlFor === control.id);
      expect(matchingLabel).toBeDefined();
      expect(matchingLabel).toHaveClass('sr-only');
    }

    // Switching editors to the opposite entries produces distinct per-entry IDs
    const m1ScoreId = scoreSelectM1.id;
    const m2NoteId = noteInputM2.id;
    await user.click(within(cards[1]).getByRole('button', { name: /edit mood score/i }));
    await user.click(within(cards[0]).getByRole('button', { name: /add note/i }));

    const scoreSelectM2 = screen.getByLabelText(/updated mood score/i) as HTMLSelectElement;
    const noteInputM1 = screen.getByLabelText(/mood entry note/i) as HTMLInputElement;
    expect(scoreSelectM2.id).not.toBe(m1ScoreId);
    expect(scoreSelectM2.id).toContain('m2');
    expect(scoreSelectM2).toHaveAttribute('name', 'mood-entry-score-m2');
    expect(noteInputM1.id).not.toBe(m2NoteId);
    expect(noteInputM1.id).toContain('m1');
    expect(noteInputM1).toHaveAttribute('name', 'mood-entry-note-m1');
  });
});
