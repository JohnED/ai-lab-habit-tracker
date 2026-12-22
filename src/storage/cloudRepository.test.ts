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
import { createSupabaseRepository, mapRowsToCloudDataset } from './cloudRepository';
import type { SupabaseClient } from '@supabase/supabase-js';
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

function createPaginatedMockClient(
  tables: Record<string, Record<string, unknown>[]>,
  failTable?: string
) {
  const rangeCalls: Array<{ table: string; from: number; to: number }> = [];
  const client = {
    from: (table: string) => {
      const state = { orders: [] as string[] };
      const builder = {
        select: () => builder,
        eq: () => builder,
        order: (column: string) => {
          state.orders.push(column);
          return builder;
        },
        range: async (from: number, to: number) => {
          rangeCalls.push({ table, from, to });
          if (table === failTable) {
            return { data: null, error: { message: 'boom' } };
          }
          const rows = [...(tables[table] ?? [])].sort((a, b) => {
            for (const col of state.orders) {
              const av = String(a[col] ?? '');
              const bv = String(b[col] ?? '');
              if (av !== bv) return av.localeCompare(bv);
            }
            return 0;
          });
          return { data: rows.slice(from, to + 1), error: null };
        },
      };
      return builder;
    },
  } as unknown as SupabaseClient;

  return { client, rangeCalls };
}

describe('createSupabaseRepository pagination', () => {
  it('paginates across multiple pages without truncating rows', async () => {
    const completionRows = Array.from({ length: 5 }, (_, idx) => ({
      user_id: 'u1',
      habit_id: 'water',
      date: `2026-12-0${idx + 1}`,
      slots: [true],
    }));
    const { client, rangeCalls } = createPaginatedMockClient({
      habits: [
        {
          user_id: 'u1',
          id: 'water',
          name: 'Water',
          target_per_day: 1,
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          created_at: '2026-12-01',
          category: null,
          note: null,
          inactive_periods: null,
          target_history: null,
          system_kind: null,
          sort_order: 0,
        },
      ],
      habit_completions: completionRows,
    });

    const repo = createSupabaseRepository(client, 'u1', { pageSize: 2 });
    const res = await repo.fetchAll();

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(Object.keys(res.value.dataset.tracker.completions)).toEqual([
      'water:2026-12-01',
      'water:2026-12-02',
      'water:2026-12-03',
      'water:2026-12-04',
      'water:2026-12-05',
    ]);
    expect(rangeCalls.filter((c) => c.table === 'habit_completions')).toEqual([
      { table: 'habit_completions', from: 0, to: 1 },
      { table: 'habit_completions', from: 2, to: 3 },
      { table: 'habit_completions', from: 4, to: 5 },
    ]);
  });

  it('returns an error Result when any paginated query fails', async () => {
    const { client } = createPaginatedMockClient({}, 'journal_entries');
    const repo = createSupabaseRepository(client, 'u1', { pageSize: 2 });
    const res = await repo.fetchAll();

    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error).toContain('Failed to fetch cloud data: boom');
  });
});
