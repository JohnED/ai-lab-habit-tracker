export type DateKey = string;

export type HabitStatus = 'active' | 'paused' | 'ended';

export interface InactivePeriod {
  kind: 'paused' | 'ended';
  /** Inclusive local start date (YYYY-MM-DD). */
  startDate: DateKey;
  /** Exclusive local end/resume date (YYYY-MM-DD); omitted when open-ended. */
  endDate?: DateKey;
}

export interface Habit {
  id: string;
  name: string;
  targetPerDay: number;
  /** Local weekdays 0 (Sunday) through 6 (Saturday). */
  weekdays: number[];
  createdAt: DateKey;
  category?: string;
  inactivePeriods?: InactivePeriod[];
}

export interface HabitInput {
  name: string;
  targetPerDay: number;
  weekdays: number[];
  category?: string;
}

export type OverrideKind = 'skip' | 'add';

export interface DateOverride {
  kind: OverrideKind;
  sourceDate?: DateKey;
  targetDate?: DateKey;
  isBonus?: boolean;
}

export interface TrackerState {
  version: 1;
  habits: Habit[];
  categories: string[];
  overrides: Record<string, DateOverride>;
  completions: Record<string, boolean[]>;
}

export type ScheduleReason = 'regular' | 'moved-in' | 'bonus' | 'skipped' | 'off-schedule';

export type HeatmapLevel = 'unscheduled' | 'zero' | 'low' | 'mid' | 'full';

export interface DaySummary {
  date: DateKey;
  completed: number;
  target: number;
  ratio: number;
  level: HeatmapLevel;
}

export interface CategoryGroup {
  key: string;
  label: string;
  habits: Habit[];
}

export type Result<T = void> = { ok: true; value: T } | { ok: false; error: string };

export interface StateResult<T = void> {
  state: TrackerState;
  result: Result<T>;
}

export function ok(): Result<void>;
export function ok<T>(value: T): Result<T>;
export function ok<T>(value?: T): Result<T> {
  return { ok: true, value: value as T };
}

export function err<T = never>(error: string): Result<T> {
  return { ok: false, error };
}

export const ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

export const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export const DEFAULT_CATEGORIES = [
  'Fitness',
  'Mental Well-being',
  'Health',
  'Productivity',
] as const;

export const ALL_FILTER = 'all';
export const CATEGORY_FILTER_PREFIX = 'category:';
export const UNCATEGORIZED_GROUP_KEY = '__uncategorized__';
export const UNCATEGORIZED_FILTER_VALUE = `${CATEGORY_FILTER_PREFIX}${UNCATEGORIZED_GROUP_KEY}`;
export const UNCATEGORIZED_LABEL = 'Uncategorized';
export const DEFAULT_HEATMAP_DAYS = 84;

export function categoryFilterValue(category: string): string {
  return `${CATEGORY_FILTER_PREFIX}${category}`;
}
