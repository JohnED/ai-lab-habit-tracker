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
