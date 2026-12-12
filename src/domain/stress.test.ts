import {
  STRESS_EDIT_WINDOW_MS,
  STRESS_SCALE,
  STRESS_TREND_DAYS,
  createEmptyStressState,
  deleteStressEntry,
  deleteStressNote,
  describeStressDay,
  getChronologicalStressNotes,
  getDailyStressSummary,
  getStressDefinition,
  getStressEntriesForDate,
  getStressTrendDays,
  isStressScoreEditable,
  logStressEntry,
  saveStressNote,
  updateStressScore,
} from './habits';

describe('stress domain', () => {
  it('exposes the 10-point lowest-to-highest perceived-strain catalog', () => {
    expect(STRESS_SCALE).toHaveLength(10);
    expect(STRESS_SCALE.map((s) => `${s.score} — ${s.label}`)).toEqual([
      '1 — Calm',
      '2 — Unhurried',
      '3 — Composed',
      '4 — Engaged',
      '5 — Stretched',
      '6 — Pressured',
      '7 — Strained',
      '8 — Taxed',
      '9 — Overloaded',
      '10 — Overwhelmed',
    ]);
    expect(getStressDefinition(1).description).toMatch(/minimal, peaceful/i);
    expect(getStressDefinition(10).description).toMatch(/unsustainable/i);
  });

  it('logs Work Stress and Home Stress independently with heatmap-ready local timestamp fields', () => {
    const t1 = new Date(2026, 11, 9, 9, 30, 0); // Wed Dec 9 09:30 local
    const t2 = new Date(2026, 11, 9, 19, 15, 0); // Wed Dec 9 19:15 local

    const r1 = logStressEntry(createEmptyStressState(), 'work', 7, 'Release deadline', t1, 'w1');
    expect(r1.result.ok).toBe(true);
    if (!r1.result.ok) return;
    expect(r1.result.value).toEqual({
      id: 'w1',
      domain: 'work',
      score: 7,
      createdAt: t1.toISOString(),
      date: '2026-12-09',
      dayOfWeek: 3,
      hourOfDay: 9,
      note: {
        text: 'Release deadline',
        createdAt: t1.toISOString(),
        updatedAt: t1.toISOString(),
      },
    });

    const r2 = logStressEntry(r1.state, 'home', 3, undefined, t2, 'h1');
    expect(r2.result.ok).toBe(true);

    expect(getStressEntriesForDate(r2.state, 'work', '2026-12-09').map((e) => e.id)).toEqual([
      'w1',
    ]);
    expect(getStressEntriesForDate(r2.state, 'home', '2026-12-09').map((e) => e.id)).toEqual([
      'h1',
    ]);
  });

  it('enforces the 15-minute score edit lock while allowing deletion and note edits at any time', () => {
    const t0 = new Date(2026, 11, 9, 10, 0, 0);
    const logged = logStressEntry(createEmptyStressState(), 'work', 5, 'Initial note', t0, 's1');

    // 14m59s -> editable
    const beforeLock = new Date(t0.getTime() + STRESS_EDIT_WINDOW_MS - 1000);
    expect(isStressScoreEditable({ createdAt: t0.toISOString() }, beforeLock.getTime())).toBe(true);
    const edited = updateStressScore(logged.state, 's1', 8, beforeLock);
    expect(edited.result.ok).toBe(true);
    expect(edited.state.entries[0].score).toBe(8);

    // 15m00s -> locked
    const atLock = new Date(t0.getTime() + STRESS_EDIT_WINDOW_MS);
    expect(isStressScoreEditable({ createdAt: t0.toISOString() }, atLock.getTime())).toBe(false);
    const lockedRes = updateStressScore(edited.state, 's1', 4, atLock);
    expect(lockedRes.result.ok).toBe(false);
    expect(lockedRes.state.entries[0].score).toBe(8);

    // Negative clock skew -> locked
    expect(isStressScoreEditable({ createdAt: t0.toISOString() }, t0.getTime() - 1000)).toBe(false);

    // Notes remain unrestricted after 15 minutes and preserve chronological metadata
    const later = new Date(t0.getTime() + 60 * 60 * 1000);
    const noted = saveStressNote(edited.state, 's1', 'Updated reflection after meeting', later);
    expect(noted.result.ok).toBe(true);
    expect(noted.state.entries[0].note).toEqual({
      text: 'Updated reflection after meeting',
      createdAt: t0.toISOString(),
      updatedAt: later.toISOString(),
    });

    const journal = getChronologicalStressNotes(noted.state);
    expect(journal).toEqual([
      {
        entryId: 's1',
        entryCreatedAt: t0.toISOString(),
        date: '2026-12-09',
        domain: 'work',
        stressScore: 8,
        noteText: 'Updated reflection after meeting',
        noteCreatedAt: t0.toISOString(),
        noteUpdatedAt: later.toISOString(),
      },
    ]);
    expect(getChronologicalStressNotes(noted.state, 'home')).toEqual([]);

    const noteCleared = deleteStressNote(noted.state, 's1');
    expect(noteCleared.entries[0].note).toBeUndefined();
    expect(noteCleared.entries[0].score).toBe(8);

    // Deletion unrestricted even after lock
    const deleted = deleteStressEntry(noteCleared, 's1');
    expect(deleted.entries).toHaveLength(0);
  });

  it('computes independent daily averages, strain-level buckets, and 30-day trends', () => {
    let state = createEmptyStressState();
    // Dec 7 work: 2, 4 -> avg 3.0 (low)
    state = logStressEntry(
      state,
      'work',
      2,
      undefined,
      new Date(2026, 11, 7, 9, 0, 0),
      'w7a'
    ).state;
    state = logStressEntry(
      state,
      'work',
      4,
      undefined,
      new Date(2026, 11, 7, 15, 0, 0),
      'w7b'
    ).state;
    // Dec 8 work: 6 -> avg 6.0 (mid)
    state = logStressEntry(
      state,
      'work',
      6,
      undefined,
      new Date(2026, 11, 8, 11, 0, 0),
      'w8'
    ).state;
    // Dec 9 work: 8, 9 -> avg 8.5 (high)
    state = logStressEntry(
      state,
      'work',
      8,
      undefined,
      new Date(2026, 11, 9, 10, 0, 0),
      'w9a'
    ).state;
    state = logStressEntry(
      state,
      'work',
      9,
      undefined,
      new Date(2026, 11, 9, 16, 0, 0),
      'w9b'
    ).state;
    // Dec 9 home: 3 -> avg 3.0 (low)
    state = logStressEntry(
      state,
      'home',
      3,
      undefined,
      new Date(2026, 11, 9, 18, 0, 0),
      'h9'
    ).state;

    expect(getDailyStressSummary(state, 'work', '2026-12-06')).toEqual({
      date: '2026-12-06',
      domain: 'work',
      average: null,
      count: 0,
      level: 'empty',
    });
    expect(getDailyStressSummary(state, 'work', '2026-12-07')).toEqual({
      date: '2026-12-07',
      domain: 'work',
      average: 3,
      count: 2,
      level: 'low',
    });
    expect(getDailyStressSummary(state, 'work', '2026-12-08').level).toBe('mid');
    expect(getDailyStressSummary(state, 'work', '2026-12-09')).toEqual({
      date: '2026-12-09',
      domain: 'work',
      average: 8.5,
      count: 2,
      level: 'high',
    });
    expect(getDailyStressSummary(state, 'home', '2026-12-09')).toEqual({
      date: '2026-12-09',
      domain: 'home',
      average: 3,
      count: 1,
      level: 'low',
    });

    const workTrend = getStressTrendDays(state, 'work', '2026-12-09');
    const homeTrend = getStressTrendDays(state, 'home', '2026-12-09');
    expect(workTrend).toHaveLength(STRESS_TREND_DAYS);
    expect(homeTrend).toHaveLength(STRESS_TREND_DAYS);
    expect(describeStressDay(workTrend[STRESS_TREND_DAYS - 1])).toMatch(
      /Avg work stress 8\.5 \/ 10 \(2 check-ins\)/
    );
    expect(describeStressDay(homeTrend[STRESS_TREND_DAYS - 2])).toMatch(/No home stress check-ins/);
  });
});
