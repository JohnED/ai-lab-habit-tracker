import {
  MOOD_EDIT_WINDOW_MS,
  MOOD_SCALE,
  MOOD_TREND_DAYS,
  createEmptyMoodState,
  deleteMoodEntry,
  deleteMoodNote,
  describeMoodDay,
  getChronologicalMoodNotes,
  getDailyMoodSummary,
  getMoodDefinition,
  getMoodEntriesForDate,
  getMoodTrendDays,
  isMoodScoreEditable,
  logMoodEntry,
  saveMoodNote,
  updateMoodScore,
} from './mood';

describe('MOOD_SCALE', () => {
  it('defines all 10 low-to-high moods in ascending order with exact labels, descriptions, and distinct visuals', () => {
    expect(MOOD_SCALE).toHaveLength(10);
    expect(MOOD_SCALE.map((m) => [m.score, m.label, m.description])).toEqual([
      [1, 'Devastated', 'Deeply overwhelmed, defeated, or hit hard by a setback.'],
      [2, 'Exhausted', 'Mentally or physically worn out, running on empty.'],
      [3, 'Anxious', 'Tense, worried, restless, or carrying low-grade stress.'],
      [4, 'Down', 'Subdued, flat, or mildly disheartened without a sharp crisis.'],
      [5, 'Unsettled', 'Slightly off-kilter, distracted, or waiting for momentum to click.'],
      [6, 'Neutral', 'Even-keeled, balanced, and neither particularly down nor lifted.'],
      [7, 'Content', 'Relaxed, settled, and comfortable with how things are going.'],
      [8, 'Focused', 'Clear-headed, engaged, and ready to get things done.'],
      [9, 'Energised', 'Positive, buoyed, and feeling good momentum.'],
      [10, 'Thriving', 'Joyful, inspired, and firing on all cylinders.'],
    ]);
    const emojis = new Set(MOOD_SCALE.map((m) => m.emoji));
    expect(emojis.size).toBe(10);
    expect(getMoodDefinition(6).label).toBe('Neutral');
  });
});

describe('mood logging, 15-minute score lock, unrestricted notes, and averages', () => {
  it('logs multiple real-time entries with local heatmap metadata and chronological ordering', () => {
    const morning = new Date(2026, 11, 9, 8, 30, 0); // Wed Dec 9, 08:30 local
    const evening = new Date(2026, 11, 9, 20, 15, 0); // Wed Dec 9, 20:15 local

    let state = createEmptyMoodState();
    const first = logMoodEntry(state, 4, '  Rough start  ', morning, 'm1');
    expect(first.result.ok).toBe(true);
    state = first.state;

    const second = logMoodEntry(state, 8, undefined, evening, 'm2');
    expect(second.result.ok).toBe(true);
    state = second.state;

    const dayEntries = getMoodEntriesForDate(state, '2026-12-09');
    expect(dayEntries).toHaveLength(2);
    expect(dayEntries[0]).toMatchObject({
      id: 'm1',
      score: 4,
      createdAt: morning.toISOString(),
      date: '2026-12-09',
      dayOfWeek: 3,
      hourOfDay: 8,
      note: {
        text: 'Rough start',
        createdAt: morning.toISOString(),
        updatedAt: morning.toISOString(),
      },
    });
    expect(dayEntries[1]).toMatchObject({
      id: 'm2',
      score: 8,
      date: '2026-12-09',
      dayOfWeek: 3,
      hourOfDay: 20,
    });
    expect(dayEntries[1].note).toBeUndefined();

    expect(getDailyMoodSummary(state, '2026-12-09')).toEqual({
      date: '2026-12-09',
      average: 6,
      count: 2,
      level: 'mid',
    });
  });

  it('allows score edits before 15 minutes and blocks them at or after 15 minutes', () => {
    const created = new Date(2026, 11, 9, 10, 0, 0);
    const { state: initial, result } = logMoodEntry(
      createEmptyMoodState(),
      5,
      undefined,
      created,
      'm1'
    );
    expect(result.ok).toBe(true);
    const entry = initial.entries[0];

    const almostLocked = new Date(created.getTime() + MOOD_EDIT_WINDOW_MS - 1000); // 14m59s
    const exactLock = new Date(created.getTime() + MOOD_EDIT_WINDOW_MS); // 15m00s
    const beforeCreation = new Date(created.getTime() - 1000);

    expect(isMoodScoreEditable(entry, created.getTime())).toBe(true);
    expect(isMoodScoreEditable(entry, almostLocked.getTime())).toBe(true);
    expect(isMoodScoreEditable(entry, exactLock.getTime())).toBe(false);
    expect(isMoodScoreEditable(entry, beforeCreation.getTime())).toBe(false);

    const edited = updateMoodScore(initial, 'm1', 7, almostLocked);
    expect(edited.result.ok).toBe(true);
    expect(edited.state.entries[0].score).toBe(7);

    const rejected = updateMoodScore(edited.state, 'm1', 9, exactLock);
    expect(rejected.result.ok).toBe(false);
    expect(rejected.state.entries[0].score).toBe(7);
  });

  it('allows adding, editing, and deleting notes after the 15-minute lock while preserving chronological metadata', () => {
    const created = new Date(2026, 11, 9, 9, 0, 0);
    let state = logMoodEntry(createEmptyMoodState(), 3, undefined, created, 'm1').state;

    const twoHoursLater = new Date(created.getTime() + 2 * 60 * 60 * 1000);
    const addedNote = saveMoodNote(state, 'm1', 'Felt tense before meeting', twoHoursLater);
    expect(addedNote.result.ok).toBe(true);
    state = addedNote.state;

    const threeHoursLater = new Date(created.getTime() + 3 * 60 * 60 * 1000);
    const editedNote = saveMoodNote(state, 'm1', 'Walked it off after lunch', threeHoursLater);
    expect(editedNote.result.ok).toBe(true);
    state = editedNote.state;

    expect(state.entries[0].score).toBe(3);
    expect(state.entries[0].note).toEqual({
      text: 'Walked it off after lunch',
      createdAt: twoHoursLater.toISOString(),
      updatedAt: threeHoursLater.toISOString(),
    });

    expect(getChronologicalMoodNotes(state)).toEqual([
      {
        entryId: 'm1',
        entryCreatedAt: created.toISOString(),
        date: '2026-12-09',
        moodScore: 3,
        noteText: 'Walked it off after lunch',
        noteCreatedAt: twoHoursLater.toISOString(),
        noteUpdatedAt: threeHoursLater.toISOString(),
      },
    ]);

    state = deleteMoodNote(state, 'm1');
    expect(state.entries[0].note).toBeUndefined();
    expect(state.entries[0].score).toBe(3);
  });

  it('deletes entries at any time and recalculates daily and 30-day averages', () => {
    const dec8 = new Date(2026, 11, 8, 12, 0, 0);
    const dec9Morning = new Date(2026, 11, 9, 9, 0, 0);
    const dec9Evening = new Date(2026, 11, 9, 18, 0, 0);

    let state = createEmptyMoodState();
    state = logMoodEntry(state, 9, undefined, dec8, 'd8').state;
    state = logMoodEntry(state, 4, undefined, dec9Morning, 'd9-1').state;
    state = logMoodEntry(state, 8, undefined, dec9Evening, 'd9-2').state;

    expect(getDailyMoodSummary(state, '2026-12-09').average).toBe(6);

    state = deleteMoodEntry(state, 'd9-1');
    expect(getDailyMoodSummary(state, '2026-12-09')).toEqual({
      date: '2026-12-09',
      average: 8,
      count: 1,
      level: 'high',
    });

    const trend = getMoodTrendDays(state, '2026-12-09');
    expect(trend).toHaveLength(MOOD_TREND_DAYS);
    expect(trend[0].date).toBe('2026-11-10');
    expect(trend[0]).toEqual({ date: '2026-11-10', average: null, count: 0, level: 'empty' });
    expect(trend[trend.length - 2].average).toBe(9);
    expect(trend[trend.length - 1].average).toBe(8);
    expect(describeMoodDay(trend[0])).toMatch(/No mood check-ins/);
    expect(describeMoodDay(trend[trend.length - 1])).toMatch(/Avg mood 8\.0 \/ 10 \(1 check-in\)/);
  });
});
