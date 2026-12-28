import { screen, within } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';
import {
  addHabit,
  createEmptyJournalState,
  createEmptyMigraineState,
  createEmptyMoodState,
  createEmptyStressState,
  createEmptyTrackerState,
  ok,
  type TrackerState,
} from '../domain/habits';
import type { CloudDataset, CloudRepository } from '../storage/cloudRepository';
import { STORAGE_KEY } from '../storage/preferences';

export function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
    removeItem: (k: string) => {
      data.delete(k);
    },
    data,
  };
}

export function stateStorage(state: TrackerState) {
  return memoryStorage({ [STORAGE_KEY]: JSON.stringify(state) });
}

export function seedWaterAndRun(createdAt = '2026-12-01'): TrackerState {
  let state = createEmptyTrackerState();
  state = addHabit(state, {
    id: 'water',
    name: 'Water',
    targetPerDay: 4,
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    createdAt,
  });
  state = addHabit(state, {
    id: 'run',
    name: 'Run',
    targetPerDay: 1,
    weekdays: [1, 3, 5],
    createdAt,
  });
  return state;
}

export async function createHabitViaModal(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
  count: number,
  days?: string[]
) {
  await user.click(screen.getByRole('button', { name: /new habit/i }));
  const dialog = screen.getByRole('dialog');
  await user.type(within(dialog).getByLabelText(/name/i), name);
  const countInput = within(dialog).getByLabelText(/times per day/i);
  await user.clear(countInput);
  await user.type(countInput, String(count));
  if (days) {
    await user.click(within(dialog).getByLabelText(/specific days/i));
    for (const day of ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']) {
      if (!days.includes(day)) {
        await user.click(within(dialog).getByRole('button', { name: day }));
      }
    }
  }
  await user.click(within(dialog).getByRole('button', { name: /create habit/i }));
}

export function getScheduledNames(pattern: RegExp = /^(Water|Run)$/): (string | null)[] {
  const list = screen.queryByRole('list', { name: /scheduled habits/i });
  return list
    ? within(list)
        .queryAllByText(pattern)
        .map((el) => el.textContent)
    : [];
}

export function getHeatmapCell(date: string): HTMLElement {
  return document.querySelector<HTMLElement>(`[data-date="${date}"]`)!;
}

export function createEmptyCloudDataset(): CloudDataset {
  return {
    tracker: createEmptyTrackerState(),
    mood: createEmptyMoodState(),
    migraine: createEmptyMigraineState(),
    stress: createEmptyStressState(),
    journal: createEmptyJournalState(),
    preferences: { theme: null, groupByCategory: false },
  };
}

export function createMockCloudRepository(
  initial: CloudDataset = createEmptyCloudDataset(),
  isEmpty = false
): CloudRepository & {
  emitRemoteChange: (table?: string) => void;
  getStored: () => CloudDataset;
} {
  let stored: CloudDataset = initial;
  let empty = isEmpty;
  const listeners = new Set<(table: string) => void>();

  return {
    fetchAll: async () => ok({ dataset: stored, isEmpty: empty }),
    upsertAll: async (dataset) => {
      stored = dataset;
      empty = false;
      return ok(undefined);
    },
    replaceAll: async (dataset) => {
      stored = dataset;
      empty = false;
      return ok(undefined);
    },
    syncTracker: async (next) => {
      stored = { ...stored, tracker: next };
      empty = false;
      return ok(undefined);
    },
    syncMood: async (next) => {
      stored = { ...stored, mood: next };
      empty = false;
      return ok(undefined);
    },
    syncStress: async (next) => {
      stored = { ...stored, stress: next };
      empty = false;
      return ok(undefined);
    },
    syncMigraine: async (next) => {
      stored = { ...stored, migraine: next };
      empty = false;
      return ok(undefined);
    },
    syncJournal: async (next) => {
      stored = { ...stored, journal: next };
      empty = false;
      return ok(undefined);
    },
    syncPreferences: async (next) => {
      stored = { ...stored, preferences: next };
      return ok(undefined);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emitRemoteChange: (table = 'habits') => {
      for (const listener of listeners) {
        listener(table);
      }
    },
    getStored: () => stored,
  };
}

export interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

export function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

export function createControlledCloudRepository(
  initial: CloudDataset = createEmptyCloudDataset(),
  isEmpty = false
) {
  const base = createMockCloudRepository(initial, isEmpty);
  const pending: Array<{
    op: string;
    commit: () => void;
    deferred: Deferred<ReturnType<typeof ok<void>> | { ok: false; error: string }>;
  }> = [];

  const enqueue = (op: string, commit: () => void) => {
    const deferred = createDeferred<ReturnType<typeof ok<void>> | { ok: false; error: string }>();
    pending.push({ op, commit, deferred });
    return deferred.promise;
  };

  return {
    ...base,
    syncTracker: (next: TrackerState, prev: TrackerState) =>
      enqueue('syncTracker', () => {
        void base.syncTracker(next, prev);
      }),
    syncMood: (next: CloudDataset['mood'], prev: CloudDataset['mood']) =>
      enqueue('syncMood', () => {
        void base.syncMood(next, prev);
      }),
    syncPreferences: (next: CloudDataset['preferences']) =>
      enqueue('syncPreferences', () => {
        void base.syncPreferences(next);
      }),
    syncMigraine: (next: CloudDataset['migraine'], prev: CloudDataset['migraine']) =>
      enqueue('syncMigraine', () => {
        void base.syncMigraine(next, prev);
      }),
    replaceAll: (dataset: CloudDataset) =>
      enqueue('replaceAll', () => {
        void base.replaceAll(dataset);
      }),
    pending,
    resolveNext: (index = 0) => {
      const item = pending.splice(index, 1)[0];
      if (!item) throw new Error('No pending cloud operation to resolve');
      item.commit();
      item.deferred.resolve(ok(undefined));
    },
    rejectNext: (error: string, index = 0) => {
      const item = pending.splice(index, 1)[0];
      if (!item) throw new Error('No pending cloud operation to reject');
      item.deferred.resolve({ ok: false, error });
    },
  };
}

export function createConstraintMockSupabaseClient() {
  const tables: Record<string, Array<Record<string, unknown>>> = {
    habit_categories: [],
    habits: [],
    habit_overrides: [],
    habit_completions: [],
    habit_extra_targets: [],
    habit_shields: [],
    mood_entries: [],
    stress_entries: [],
    migraine_entries: [],
    pain_medications: [],
    medication_intakes: [],
    journal_entries: [],
    user_preferences: [],
  };

  const enforceConstraints = (table: string, rows: Array<Record<string, unknown>>) => {
    for (const row of rows) {
      const uid = String(row.user_id ?? '');
      if (table === 'habit_categories') {
        const lower = String(row.name ?? '').toLowerCase();
        const existing = tables.habit_categories.find(
          (r) => r.user_id === uid && String(r.name).toLowerCase() === lower && r.name !== row.name
        );
        if (existing) {
          return {
            message:
              'duplicate key value violates unique constraint habit_categories_user_lower_name_idx',
          };
        }
      }
      if (table === 'habits' && row.category) {
        const hasCat = tables.habit_categories.some(
          (c) => c.user_id === uid && c.name === row.category
        );
        if (!hasCat) {
          return {
            message: `insert or update on table "habits" violates foreign key constraint "habits_category_fk"`,
          };
        }
      }
      if (table === 'habit_shields') {
        const count = Number(row.count);
        if (!Number.isInteger(count) || count < 0 || count > 8) {
          return { message: 'new row for relation "habit_shields" violates check constraint' };
        }
      }
    }
    return null;
  };

  return {
    tables,
    from: (table: string) => {
      const filters: Array<{ col: string; val: unknown }> = [];
      const builder = {
        select: () => builder,
        eq: (col: string, val: unknown) => {
          filters.push({ col, val });
          return builder;
        },
        order: () => builder,
        range: async (fromIdx: number, toIdx: number) => {
          const filtered = (tables[table] ?? []).filter((r) =>
            filters.every((f) => r[f.col] === f.val)
          );
          return { data: filtered.slice(fromIdx, toIdx + 1), error: null };
        },
        upsert: async (payload: Record<string, unknown> | Array<Record<string, unknown>>) => {
          const rows = Array.isArray(payload) ? payload : [payload];
          const errObj = enforceConstraints(table, rows);
          if (errObj) return { error: errObj };
          const list = tables[table] ?? (tables[table] = []);
          for (const row of rows) {
            const idx = list.findIndex(
              (r) =>
                r.user_id === row.user_id &&
                (row.id ? r.id === row.id : row.name ? r.name === row.name : true)
            );
            if (idx >= 0) list[idx] = { ...list[idx], ...row };
            else list.push({ ...row });
          }
          return { error: null };
        },
      };
      return builder;
    },
  };
}
