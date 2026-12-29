import { describe, expect, it } from 'vitest';
import {
  JOURNAL_TEMPLATES,
  addJournalEntry,
  buildUnifiedJournalFeed,
  createEmptyJournalState,
  createEmptyMigraineState,
  createEmptyMoodState,
  createEmptyStressState,
  deleteJournalEntry,
  extractPlainText,
  getJournalTemplateById,
  logMigraineEntry,
  logMoodEntry,
  logStressEntry,
  sanitizeJournalHtml,
  updateJournalEntry,
  type MoodState,
  type StressState,
} from './habits';

describe('sanitizeJournalHtml', () => {
  it('preserves allowlisted formatting tags and normalizes b/i/div', () => {
    const raw =
      '<div><b>Bold</b> <i>Italic</i> <u>Under</u></div><ul><li>One</li></ul><ol><li>Two</li></ol><br/>';
    expect(sanitizeJournalHtml(raw)).toBe(
      '<p><strong>Bold</strong> <em>Italic</em> <u>Under</u></p><ul><li>One</li></ul><ol><li>Two</li></ol><br>'
    );
  });

  it('strips script, iframe, style blocks and all attributes', () => {
    const raw =
      '<p class="x" onclick="alert(1)">Safe</p><script>alert("xss")</script><iframe src="https://evil.test">bad</iframe><img src=x onerror=alert(1)>';
    const sanitized = sanitizeJournalHtml(raw);
    expect(sanitized).toBe('<p>Safe</p>');
    expect(sanitized).not.toContain('script');
    expect(sanitized).not.toContain('iframe');
    expect(sanitized).not.toContain('onerror');
    expect(sanitized).not.toContain('onclick');
  });

  it('blocks nested-tag, comment, doctype, processing-instruction, template, math, and attribute-smuggling XSS bypasses', () => {
    const payloads = [
      '<<x>script>alert(1)</<x>script>',
      '<<x>img src=x onerror=alert(1)>',
      '<<x>svg onload=alert(1)>',
      '<p>a <!-- b',
      '<!DOCTYPE html><img src=x onerror=alert(1)>',
      '<?xml version="1.0"?>',
      '<template><script>alert(1)</script></template>',
      '<math><mtext><img src=x onerror=alert(1)></mtext></math>',
    ];

    for (const payload of payloads) {
      const sanitized = sanitizeJournalHtml(payload);
      expect(sanitized).not.toMatch(/<(script|img|svg|iframe|template|math|!|\?)/i);
      expect(sanitizeJournalHtml(sanitized)).toBe(sanitized);
    }

    expect(sanitizeJournalHtml('<strong foo="a>b">hi</strong>')).toBe('<strong>hi</strong>');
    const comparison = sanitizeJournalHtml('1 < 2 and 3 > 2');
    expect(comparison).toBe('1 &lt; 2 and 3 &gt; 2');
    expect(extractPlainText(comparison)).toBe('1 < 2 and 3 > 2');
  });

  it('extracts readable plain text', () => {
    expect(extractPlainText('<p>Hello <strong>world</strong></p><ul><li>Item 1</li></ul>')).toBe(
      'Hello world\nItem 1'
    );
  });
});

describe('standalone journal CRUD', () => {
  it('creates an entry with write-time timestamps and default null templateId', () => {
    const now = new Date(2026, 11, 16, 14, 30, 0);
    const { state, result } = addJournalEntry(
      createEmptyJournalState(),
      { contentHtml: '<p><strong>Great</strong> day</p>' },
      now
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.createdAt).toBe(now.toISOString());
    expect(result.value.updatedAt).toBe(now.toISOString());
    expect(result.value.date).toBe('2026-12-16');
    expect(result.value.templateId).toBeNull();
    expect(result.value.contentHtml).toBe('<p><strong>Great</strong> day</p>');
    expect(state.entries).toHaveLength(1);
  });

  it('rejects empty or whitespace-only entries', () => {
    const { state, result } = addJournalEntry(createEmptyJournalState(), {
      contentHtml: '<p>   <br> </p>',
    });
    expect(result.ok).toBe(false);
    expect(state.entries).toHaveLength(0);
  });

  it('updates content and updatedAt while preserving createdAt, and deletes entries', () => {
    const t1 = new Date(2026, 11, 16, 9, 0, 0);
    const t2 = new Date(2026, 11, 16, 11, 15, 0);
    const added = addJournalEntry(
      createEmptyJournalState(),
      { id: 'j1', contentHtml: '<p>Initial</p>' },
      t1
    );
    const updated = updateJournalEntry(
      added.state,
      'j1',
      { contentHtml: '<p><em>Updated</em></p>' },
      t2
    );

    expect(updated.result.ok).toBe(true);
    if (!updated.result.ok) return;
    expect(updated.result.value.createdAt).toBe(t1.toISOString());
    expect(updated.result.value.updatedAt).toBe(t2.toISOString());
    expect(updated.result.value.contentHtml).toBe('<p><em>Updated</em></p>');

    const deleted = deleteJournalEntry(updated.state, 'j1');
    expect(deleted.result.ok).toBe(true);
    expect(deleted.state.entries).toHaveLength(0);
  });
});

describe('buildUnifiedJournalFeed', () => {
  it('aggregates all 5 sources newest-first and filters by category tab', () => {
    const tMood = new Date(2026, 11, 16, 8, 0, 0);
    const tWork = new Date(2026, 11, 16, 10, 0, 0);
    const tHome = new Date(2026, 11, 16, 12, 0, 0);
    const tMigraine = new Date(2026, 11, 16, 14, 0, 0);
    const tJournal = new Date(2026, 11, 16, 16, 0, 0);

    const moodState = logMoodEntry(createEmptyMoodState(), 7, 'Calm morning', tMood).state;
    let stressState = logStressEntry(
      createEmptyStressState(),
      'work',
      6,
      'Tight deadline',
      tWork
    ).state;
    stressState = logStressEntry(stressState, 'home', 3, 'Quiet lunch', tHome).state;
    const migraineState = logMigraineEntry(
      createEmptyMigraineState(),
      {
        date: '2026-12-16',
        status: 'yes',
        painScore: 6,
        startTime: '14:00',
        endDate: '2026-12-16',
        endTime: '15:30',
        note: 'Started behind eyes',
        endNote: 'Cleared after rest',
      },
      '2026-12-16',
      tMigraine
    ).state;
    const journalState = addJournalEntry(
      createEmptyJournalState(),
      { contentHtml: '<p><strong>Evening</strong> reflection</p>' },
      tJournal
    ).state;

    const all = buildUnifiedJournalFeed({
      journalState,
      moodState,
      stressState,
      migraineState,
      filter: 'all',
    });

    expect(all.map((i) => i.source)).toEqual([
      'journal',
      'migraines',
      'migraines',
      'home-stress',
      'work-stress',
      'mood',
    ]);
    expect(all[0].plainText).toBe('Evening reflection');
    expect(all[1].plainText).toBe('Cleared after rest');
    expect(all[2].plainText).toBe('Started behind eyes');

    const onlyWork = buildUnifiedJournalFeed({
      journalState,
      moodState,
      stressState,
      migraineState,
      filter: 'work-stress',
    });
    expect(onlyWork).toHaveLength(1);
    expect(onlyWork[0].plainText).toBe('Tight deadline');

    const onlyJournal = buildUnifiedJournalFeed({
      journalState,
      moodState,
      stressState,
      migraineState,
      filter: 'journal',
    });
    expect(onlyJournal).toHaveLength(1);
    expect(onlyJournal[0].contentHtml).toBe('<p><strong>Evening</strong> reflection</p>');
  });

  it('normalizes legacy tracker notes missing explicit note timestamps', () => {
    const parentIso = new Date(2026, 11, 15, 9, 30, 0).toISOString();
    const legacyMoodState: MoodState = {
      version: 1,
      entries: [
        {
          id: 'legacy-m1',
          score: 6,
          createdAt: parentIso,
          date: '2026-12-15',
          dayOfWeek: 2,
          hourOfDay: 9,
          note: { text: 'Legacy mood note', createdAt: '', updatedAt: '' },
        },
      ],
    };
    const legacyStressState: StressState = {
      version: 1,
      entries: [
        {
          id: 'legacy-s1',
          domain: 'work',
          score: 5,
          createdAt: '',
          date: '2026-12-14',
          dayOfWeek: 1,
          hourOfDay: 0,
          note: { text: 'Legacy stress note without any timestamp', createdAt: '', updatedAt: '' },
        },
      ],
    };

    const feed = buildUnifiedJournalFeed({
      journalState: createEmptyJournalState(),
      moodState: legacyMoodState,
      stressState: legacyStressState,
      migraineState: createEmptyMigraineState(),
    });

    expect(feed).toHaveLength(2);
    expect(feed[0].plainText).toBe('Legacy mood note');
    expect(feed[0].timestamp).toBe(parentIso);
    expect(feed[1].plainText).toBe('Legacy stress note without any timestamp');
    expect(feed[1].date).toBe('2026-12-14');
    expect(Number.isNaN(feed[1].sortTimestampMs)).toBe(false);
  });
});

describe('JOURNAL_TEMPLATES catalog', () => {
  it('lists Blank / Freeform first as default and includes all 5 starter templates', () => {
    expect(JOURNAL_TEMPLATES[0]).toMatchObject({
      id: null,
      label: 'Blank / Freeform',
      starterHtml: '',
    });

    const ids = JOURNAL_TEMPLATES.slice(1).map((t) => t.id);
    expect(ids).toEqual([
      'expressive-writing',
      'cbt-thought-record',
      'interstitial-journaling',
      'bullet-rapid-log',
      'stoic-reflection',
    ]);

    expect(getJournalTemplateById(null).id).toBeNull();
    expect(getJournalTemplateById('').id).toBeNull();
    expect(getJournalTemplateById('cbt-thought-record').id).toBe('cbt-thought-record');
    expect(getJournalTemplateById('unknown-future-template').id).toBeNull();
  });

  it('uses only safe allowlisted HTML tags so sanitizeJournalHtml matches starterHtml exactly', () => {
    for (const template of JOURNAL_TEMPLATES) {
      expect(sanitizeJournalHtml(template.starterHtml)).toBe(template.starterHtml);
      if (template.id !== null) {
        expect(extractPlainText(template.starterHtml).length).toBeGreaterThan(0);
      }
    }
  });
});
