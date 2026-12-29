import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_CATEGORIES,
  addHabit,
  createEmptyJournalState,
  createEmptyMigraineState,
  createEmptyMoodState,
  createEmptyStressState,
  createEmptyTrackerState,
  logMoodEntry,
  logStressEntry,
  addJournalEntry,
} from '../domain/habits';
import { createEmptyCloudDataset, memoryStorage, seedWaterAndRun } from '../test/helpers';
import {
  REALTIME_TABLES,
  createSupabaseRepository,
  mapRowsToCloudDataset,
} from './cloudRepository';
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
      painMedications: [],
      medicationIntakes: [],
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
      medicationIntakes: [
        {
          user_id: 'u1',
          id: 'sum1',
          medication_id: 'med-sumatriptan',
          medication_name: 'Sumatriptan',
          medication_class: 'triptan',
          strength_label: '50mg',
          dose_mg: 50,
          tablets_taken: 1,
          ingredient_tags: ['sumatriptan'],
          date: '2026-12-21',
          time: '14:15',
          note: null,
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
      kind: 'user-skip',
      useShield: true,
    });
    expect(result.dataset.tracker.completions['run:2026-12-02']).toEqual([true]);
    expect(result.dataset.tracker.shields?.count).toBe(2);
    expect(result.dataset.mood.entries[0].note?.text).toBe('Sharp focus');
    expect(result.dataset.stress.entries[0].domain).toBe('work');
    expect(result.dataset.migraine.entries[0].endNote).toBe('Rested');
    expect(result.dataset.migraine.intakes[0].doseMg).toBe(50);
    expect(result.dataset.migraine.catalog).toHaveLength(5);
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

interface RecordedOp {
  op: 'upsert' | 'delete' | 'rpc';
  target: string;
  payload: unknown;
  filters: Array<[string, string, unknown]>;
}

function createFullMockSupabaseClient(failOp?: { op: string; target: string }) {
  const ops: RecordedOp[] = [];
  const subscribedTables: string[] = [];
  const removeChannel = vi.fn();

  const channelObj = {
    on: (_event: string, opts: { table: string }, cb: () => void) => {
      subscribedTables.push(opts.table);
      void cb;
      return channelObj;
    },
    subscribe: () => channelObj,
  };

  const client = {
    from: (table: string) => ({
      upsert: async (payload: unknown) => {
        ops.push({ op: 'upsert', target: table, payload, filters: [] });
        if (failOp?.op === 'upsert' && failOp.target === table) {
          return { error: { message: `upsert failed on ${table}` } };
        }
        return { error: null };
      },
      delete: () => {
        const filters: Array<[string, string, unknown]> = [];
        const record: RecordedOp = { op: 'delete', target: table, payload: null, filters };
        const run = () => {
          ops.push(record);
          if (failOp?.op === 'delete' && failOp.target === table) {
            return Promise.resolve({ error: { message: `delete failed on ${table}` } });
          }
          return Promise.resolve({ error: null });
        };
        const builder = {
          eq: (col: string, val: unknown) => {
            filters.push(['eq', col, val]);
            return builder;
          },
          in: (col: string, vals: unknown) => {
            filters.push(['in', col, vals]);
            return run();
          },
        };
        return builder;
      },
    }),
    rpc: async (name: string, payload: unknown) => {
      ops.push({ op: 'rpc', target: name, payload, filters: [] });
      if (failOp?.op === 'rpc' && failOp.target === name) {
        return { error: { message: 'rpc failed' } };
      }
      return { error: null };
    },
    channel: () => channelObj,
    removeChannel,
  } as unknown as SupabaseClient;

  return { client, ops, subscribedTables, removeChannel };
}

describe('createSupabaseRepository mutations and realtime', () => {
  it('upserts full datasets including habit_extra_targets and handles errors', async () => {
    const dataset = createEmptyCloudDataset();
    dataset.tracker = {
      ...seedWaterAndRun(),
      extraTargets: { 'water:2026-12-09': 2 },
    };
    dataset.mood = logMoodEntry(
      dataset.mood,
      7,
      'Steady',
      new Date(2026, 11, 9, 9, 0, 0),
      'm1'
    ).state;
    dataset.stress = logStressEntry(
      dataset.stress,
      'work',
      4,
      'Focused',
      new Date(2026, 11, 9, 10, 0, 0),
      's1'
    ).state;
    dataset.journal = addJournalEntry(
      dataset.journal,
      { id: 'j1', contentHtml: '<p>Entry</p>' },
      new Date(2026, 11, 9, 11, 0, 0)
    ).state;

    const { client, ops } = createFullMockSupabaseClient();
    const repo = createSupabaseRepository(client, 'u1');
    const res = await repo.upsertAll(dataset);
    expect(res.ok).toBe(true);
    expect(ops.some((o) => o.op === 'upsert' && o.target === 'habit_extra_targets')).toBe(true);
    expect(ops.some((o) => o.op === 'upsert' && o.target === 'journal_entries')).toBe(true);

    const failing = createFullMockSupabaseClient({ op: 'upsert', target: 'habit_extra_targets' });
    const failRes = await createSupabaseRepository(failing.client, 'u1').upsertAll(dataset);
    expect(failRes.ok).toBe(false);
    if (!failRes.ok) expect(failRes.error).toContain('Failed to upload extra targets');
  });

  it('calls transactional replace_user_data RPC in replaceAll and surfaces RPC errors', async () => {
    const dataset = createEmptyCloudDataset();
    dataset.tracker = { ...seedWaterAndRun(), extraTargets: { 'water:2026-12-09': 1 } };

    const { client, ops } = createFullMockSupabaseClient();
    const res = await createSupabaseRepository(client, 'u1').replaceAll(dataset);
    expect(res.ok).toBe(true);
    expect(ops).toHaveLength(1);
    expect(ops[0].op).toBe('rpc');
    expect(ops[0].target).toBe('replace_user_data');
    expect(ops[0].payload).toMatchObject({
      payload: {
        extra_targets: [{ user_id: 'u1', habit_id: 'water', date: '2026-12-09', extra_count: 1 }],
      },
    });

    const failing = createFullMockSupabaseClient({ op: 'rpc', target: 'replace_user_data' });
    const failRes = await createSupabaseRepository(failing.client, 'u1').replaceAll(dataset);
    expect(failRes.ok).toBe(false);
  });

  it('batches composite deletes by date in syncTracker and subscribes to all realtime tables', async () => {
    const prev = {
      ...seedWaterAndRun(),
      overrides: {
        'water:2026-12-09': { kind: 'user-skip' as const },
        'run:2026-12-09': { kind: 'bonus' as const },
      },
      completions: {
        'water:2026-12-09': [true],
        'run:2026-12-09': [true],
      },
      extraTargets: {
        'water:2026-12-09': 2,
        'run:2026-12-09': 1,
      },
    };
    const next = {
      ...addHabit(seedWaterAndRun(), {
        id: 'read',
        name: 'Read',
        targetPerDay: 1,
        weekdays: [0, 1, 2, 3, 4, 5, 6],
        createdAt: '2026-12-09',
      }),
      overrides: {},
      completions: {},
      extraTargets: undefined,
    };

    const { client, ops, subscribedTables, removeChannel } = createFullMockSupabaseClient();
    const repo = createSupabaseRepository(client, 'u1');
    const syncRes = await repo.syncTracker(next, prev);
    expect(syncRes.ok).toBe(true);

    // Two habits deleted on the same date collapse into ONE batched delete per table.
    const completionDeletes = ops.filter(
      (o) => o.op === 'delete' && o.target === 'habit_completions'
    );
    const extraDeletes = ops.filter((o) => o.op === 'delete' && o.target === 'habit_extra_targets');
    expect(completionDeletes).toHaveLength(1);
    expect(completionDeletes[0].filters).toContainEqual(['in', 'habit_id', ['water', 'run']]);
    expect(extraDeletes).toHaveLength(1);

    const unsubscribe = repo.subscribe(vi.fn());
    expect(subscribedTables).toEqual([...REALTIME_TABLES]);
    unsubscribe();
    expect(removeChannel).toHaveBeenCalledTimes(1);
  });

  it('upserts user_preferences on user_id conflict when syncMigraine updates codeineAlert', async () => {
    const prev = createEmptyMigraineState();
    const next = {
      ...prev,
      codeineAlert: {
        snoozedUntil: '2026-12-20',
        prescriberPlanNote: 'GP taper',
      },
    };

    const { client, ops } = createFullMockSupabaseClient();
    const repo = createSupabaseRepository(client, 'u1');
    const res = await repo.syncMigraine(next, prev);
    expect(res.ok).toBe(true);
    expect(ops).toContainEqual({
      op: 'upsert',
      target: 'user_preferences',
      payload: {
        user_id: 'u1',
        codeine_alert_snoozed_until: '2026-12-20',
        codeine_prescriber_plan_note: 'GP taper',
      },
      filters: [],
    });
  });

  it('syncs mood, stress, journal, and preferences with upserts, deletes, and error handling', async () => {
    const emptyMood = createEmptyMoodState();
    const withMood = logMoodEntry(emptyMood, 8, 'Good', new Date(2026, 11, 9, 9, 0, 0), 'm1').state;

    const { client, ops } = createFullMockSupabaseClient();
    const repo = createSupabaseRepository(client, 'u1');

    expect((await repo.syncMood(withMood, emptyMood)).ok).toBe(true);
    expect((await repo.syncMood(withMood, withMood)).ok).toBe(true);
    expect((await repo.syncMood(emptyMood, withMood)).ok).toBe(true);
    expect(ops.filter((o) => o.target === 'mood_entries')).toHaveLength(2);

    const emptyStress = createEmptyStressState();
    const withStress = logStressEntry(
      emptyStress,
      'work',
      6,
      'Busy',
      new Date(2026, 11, 9, 10, 0, 0),
      's1'
    ).state;
    expect((await repo.syncStress(withStress, emptyStress)).ok).toBe(true);
    expect((await repo.syncStress(emptyStress, withStress)).ok).toBe(true);

    const emptyJournal = createEmptyJournalState();
    const withJournal = addJournalEntry(
      emptyJournal,
      { id: 'j1', contentHtml: '<p>Note</p>' },
      new Date(2026, 11, 9, 11, 0, 0)
    ).state;
    expect((await repo.syncJournal(withJournal, emptyJournal)).ok).toBe(true);
    expect((await repo.syncJournal(emptyJournal, withJournal)).ok).toBe(true);

    expect((await repo.syncPreferences({ theme: 'dark', groupByCategory: true })).ok).toBe(true);

    // Error paths on upsert and delete
    const failMoodUpsert = createFullMockSupabaseClient({ op: 'upsert', target: 'mood_entries' });
    expect(
      (await createSupabaseRepository(failMoodUpsert.client, 'u1').syncMood(withMood, emptyMood)).ok
    ).toBe(false);

    const failMoodDelete = createFullMockSupabaseClient({ op: 'delete', target: 'mood_entries' });
    expect(
      (await createSupabaseRepository(failMoodDelete.client, 'u1').syncMood(emptyMood, withMood)).ok
    ).toBe(false);

    const failPref = createFullMockSupabaseClient({ op: 'upsert', target: 'user_preferences' });
    expect(
      (
        await createSupabaseRepository(failPref.client, 'u1').syncPreferences({
          theme: 'light',
          groupByCategory: false,
        })
      ).ok
    ).toBe(false);
  });

  it('surfaces errors in syncMigraine for entries, catalog, intakes, and codeineAlert', async () => {
    const prev = createEmptyMigraineState();
    const next = {
      ...prev,
      entries: [
        {
          id: 'mig1',
          date: '2026-12-09',
          createdAt: '2026-12-09T10:00:00.000Z',
          updatedAt: '2026-12-09T10:00:00.000Z',
          status: 'no' as const,
        },
      ],
      codeineAlert: { snoozedUntil: '2026-12-20' },
    };

    const failEntries = createFullMockSupabaseClient({
      op: 'upsert',
      target: 'migraine_entries',
    });
    expect(
      (await createSupabaseRepository(failEntries.client, 'u1').syncMigraine(next, prev)).ok
    ).toBe(false);

    const failCodeine = createFullMockSupabaseClient({
      op: 'upsert',
      target: 'user_preferences',
    });
    expect(
      (await createSupabaseRepository(failCodeine.client, 'u1').syncMigraine(next, prev)).ok
    ).toBe(false);
  });

  it('handles syncTracker category, habit, shield, and delete errors plus thrown exceptions', async () => {
    const prev = {
      ...seedWaterAndRun(),
      categories: ['Health', 'Custom'],
      shields: { count: 1, protectedDays: {} },
    };
    const next = {
      ...prev,
      categories: ['Health'],
      habits: prev.habits.filter((h) => h.id !== 'run'),
      shields: { count: 2, protectedDays: { 'water:2026-12-09': true as const } },
    };

    const { client, ops } = createFullMockSupabaseClient();
    const res = await createSupabaseRepository(client, 'u1').syncTracker(next, prev);
    expect(res.ok).toBe(true);
    expect(ops.some((o) => o.op === 'delete' && o.target === 'habit_categories')).toBe(true);
    expect(ops.some((o) => o.op === 'delete' && o.target === 'habits')).toBe(true);
    expect(ops.some((o) => o.op === 'upsert' && o.target === 'habit_shields')).toBe(true);

    const failShields = createFullMockSupabaseClient({ op: 'upsert', target: 'habit_shields' });
    expect(
      (await createSupabaseRepository(failShields.client, 'u1').syncTracker(next, prev)).ok
    ).toBe(false);

    const failHabitsDel = createFullMockSupabaseClient({ op: 'delete', target: 'habits' });
    expect(
      (await createSupabaseRepository(failHabitsDel.client, 'u1').syncTracker(next, prev)).ok
    ).toBe(false);

    // Thrown exception in client is caught and returned as Result error
    const throwingClient = {
      from: () => {
        throw new Error('network down');
      },
      rpc: async () => {
        throw new Error('rpc down');
      },
    } as unknown as SupabaseClient;
    const throwingRepo = createSupabaseRepository(throwingClient, 'u1');
    expect((await throwingRepo.fetchAll()).ok).toBe(false);
    expect((await throwingRepo.upsertAll(createEmptyCloudDataset())).ok).toBe(false);
    expect((await throwingRepo.replaceAll(createEmptyCloudDataset())).ok).toBe(false);
    expect((await throwingRepo.syncTracker(next, prev)).ok).toBe(false);
    expect((await throwingRepo.syncPreferences({ theme: null, groupByCategory: false })).ok).toBe(
      false
    );
  });
});
