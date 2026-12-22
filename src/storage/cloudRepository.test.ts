import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CATEGORIES,
  createEmptyJournalState,
  createEmptyMigraineState,
  createEmptyMoodState,
  createEmptyStressState,
  createEmptyTrackerState,
} from '../domain/habits';
import { createEmptyCloudDataset, memoryStorage, seedWaterAndRun } from '../test/helpers';
import { mapRowsToCloudDataset } from './cloudRepository';
import { hasLocalDataset, readLocalDataset } from './legacyImport';
import { JOURNAL_STORAGE_KEY, MOOD_STORAGE_KEY, STORAGE_KEY } from './preferences';

describe('mapRowsToCloudDataset', () => {
  it('returns empty states and isEmpty=true when no user rows exist', () => {
    const result = mapRowsToCloudDataset({
      categories: [],
      habits: [],
      overrides: [],
      completions: [],
      shields: [],
      mood: [],
      stress: [],
      migraine: [],
      sumatriptan: [],
      journal: [],
      preferences: [],
    });

    expect(result.isEmpty).toBe(true);
    expect(result.dataset.tracker).toEqual(createEmptyTrackerState());
    expect(result.dataset.mood).toEqual(createEmptyMoodState());
    expect(result.dataset.stress).toEqual(createEmptyStressState());
    expect(result.dataset.migraine).toEqual(createEmptyMigraineState());
    expect(result.dataset.journal).toEqual(createEmptyJournalState());
    expect(result.dataset.preferences).toEqual({ theme: null, groupByCategory: false });
  });

  it('maps normalized rows accurately back to domain states and sanitizes journal HTML', () => {
    const result = mapRowsToCloudDataset({
      categories: [
        { user_id: 'u1', name: 'Health', sort_order: 1 },
        { user_id: 'u1', name: 'Fitness', sort_order: 0 },
      ],
      habits: [
        {
          user_id: 'u1',
          id: 'run',
          name: 'Run',
          target_per_day: 1,
          weekdays: [1, 3, 5],
          created_at: '2026-12-01',
          category: 'Fitness',
          note: 'Outdoor',
          inactive_periods: null,
          target_history: [{ effectiveFrom: '2026-12-01', targetPerDay: 1 }],
          system_kind: null,
          sort_order: 0,
        },
      ],
      overrides: [
        {
          user_id: 'u1',
          habit_id: 'run',
          date: '2026-12-04',
          kind: 'skip',
          source_date: null,
          target_date: null,
          is_bonus: null,
          is_user_skip: true,
          use_shield: true,
        },
      ],
      completions: [{ user_id: 'u1', habit_id: 'run', date: '2026-12-02', slots: [true] }],
      shields: [{ user_id: 'u1', count: 2, protected_days: { 'run:2026-12-04': true } }],
      mood: [
        {
          user_id: 'u1',
          id: 'm1',
          score: 8,
          created_at: '2026-12-22T09:00:00.000Z',
          date: '2026-12-22',
          day_of_week: 2,
          hour_of_day: 9,
          note_text: 'Sharp focus',
          note_created_at: '2026-12-22T09:05:00.000Z',
          note_updated_at: '2026-12-22T09:05:00.000Z',
        },
      ],
      stress: [
        {
          user_id: 'u1',
          id: 's1',
          domain: 'work',
          score: 4,
          created_at: '2026-12-22T10:00:00.000Z',
          date: '2026-12-22',
          day_of_week: 2,
          hour_of_day: 10,
          note_text: null,
          note_created_at: null,
          note_updated_at: null,
        },
      ],
      migraine: [
        {
          user_id: 'u1',
          id: 'mig1',
          date: '2026-12-21',
          created_at: '2026-12-21T14:00:00.000Z',
          updated_at: '2026-12-21T18:00:00.000Z',
          status: 'yes',
          pain_score: 6,
          start_time: '14:00',
          end_date: '2026-12-21',
          end_time: '18:00',
          note: 'Glare',
          end_note: 'Rested',
        },
      ],
      sumatriptan: [
        {
          user_id: 'u1',
          id: 'sum1',
          date: '2026-12-21',
          time: '14:15',
          dose_mg: 50,
          created_at: '2026-12-21T14:15:00.000Z',
          updated_at: '2026-12-21T14:15:00.000Z',
        },
      ],
      journal: [
        {
          user_id: 'u1',
          id: 'j1',
          content_html: '<p><strong>Good</strong> day</p><script>alert(1)</script>',
          plain_text: 'Good day',
          created_at: '2026-12-22T11:00:00.000Z',
          updated_at: '2026-12-22T11:00:00.000Z',
          date: '2026-12-22',
          template_id: null,
        },
      ],
      preferences: [{ user_id: 'u1', theme: 'dark', group_by_category: true }],
    });

    expect(result.isEmpty).toBe(false);
    expect(result.dataset.tracker.categories).toEqual(['Fitness', 'Health']);
    expect(result.dataset.tracker.habits[0].id).toBe('run');
    expect(result.dataset.tracker.overrides['run:2026-12-04']).toEqual({
      kind: 'skip',
      isUserSkip: true,
      useShield: true,
    });
    expect(result.dataset.tracker.completions['run:2026-12-02']).toEqual([true]);
    expect(result.dataset.tracker.shields?.count).toBe(2);
    expect(result.dataset.mood.entries[0].note?.text).toBe('Sharp focus');
    expect(result.dataset.stress.entries[0].domain).toBe('work');
    expect(result.dataset.migraine.entries[0].endNote).toBe('Rested');
    expect(result.dataset.migraine.medications[0].doseMg).toBe(50);
    expect(result.dataset.journal.entries[0].contentHtml).toBe('<p><strong>Good</strong> day</p>');
    expect(result.dataset.preferences).toEqual({ theme: 'dark', groupByCategory: true });
  });
});

describe('legacyImport', () => {
  it('detects empty vs populated legacy localStorage payloads and tolerates malformed JSON', () => {
    expect(hasLocalDataset(createEmptyCloudDataset())).toBe(false);

    const legacy = memoryStorage({
      [STORAGE_KEY]: JSON.stringify(seedWaterAndRun()),
      [MOOD_STORAGE_KEY]: '{broken',
      [JOURNAL_STORAGE_KEY]: JSON.stringify({
        version: 1,
        entries: [
          {
            id: 'j-legacy',
            contentHtml: '<p>Saved locally</p>',
            createdAt: '2026-12-20T08:00:00.000Z',
          },
        ],
      }),
    });

    const dataset = readLocalDataset(legacy);
    expect(hasLocalDataset(dataset)).toBe(true);
    expect(dataset.tracker.habits).toHaveLength(2);
    expect(dataset.tracker.categories).toEqual([...DEFAULT_CATEGORIES]);
    expect(dataset.mood.entries).toEqual([]);
    expect(dataset.journal.entries).toHaveLength(1);
  });
});
