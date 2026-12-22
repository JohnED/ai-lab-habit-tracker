export type DateKey = string;

export type HabitStatus = 'active' | 'paused' | 'ended';

export type SystemHabitKind = 'mood' | 'migraine';

export interface InactivePeriod {
  kind: 'paused' | 'ended';
  /** Inclusive local start date (YYYY-MM-DD). */
  startDate: DateKey;
  /** Exclusive local end/resume date (YYYY-MM-DD); omitted when open-ended. */
  endDate?: DateKey;
}

export interface TargetChange {
  /** Inclusive local date (YYYY-MM-DD) when this daily target took effect. */
  effectiveFrom: DateKey;
  targetPerDay: number;
}

export interface Habit {
  id: string;
  name: string;
  targetPerDay: number;
  /** Local weekdays 0 (Sunday) through 6 (Saturday). */
  weekdays: number[];
  createdAt: DateKey;
  category?: string;
  note?: string;
  inactivePeriods?: InactivePeriod[];
  targetHistory?: TargetChange[];
  systemKind?: SystemHabitKind;
}

export interface HabitInput {
  name: string;
  targetPerDay: number;
  weekdays: number[];
  category?: string;
  note?: string;
}

export type OverrideKind = 'skip' | 'add';

export interface DateOverride {
  kind: OverrideKind;
  sourceDate?: DateKey;
  targetDate?: DateKey;
  isBonus?: boolean;
  /** True when an everyday habit was explicitly skipped by the user for this date. */
  isUserSkip?: boolean;
  /** True when the user chose to spend a central Shield to protect the streak on this skipped day. */
  useShield?: boolean;
}

export interface ShieldLedger {
  /** Centrally held Shields available to protect missed days, clamped to [0, MAX_SHIELDS]. */
  count: number;
  /** Dates where a Shield was automatically consumed to protect a habit, keyed by `${habitId}:${date}`. */
  protectedDays: Record<string, true>;
}

export interface StreakSnapshot {
  shields: ShieldLedger;
  /** Current active streak (consecutive scheduled full-target days) per habit id. */
  streaks: Record<string, number>;
}

export interface TrackerState {
  version: 1;
  habits: Habit[];
  categories: string[];
  overrides: Record<string, DateOverride>;
  completions: Record<string, boolean[]>;
  shields?: ShieldLedger;
  /** Per-date ad hoc extra daily target counts (> 0), keyed by `${habitId}:${date}`. */
  extraTargets?: Record<string, number>;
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
export const MAX_FUTURE_DAYS = 30;
/** Consecutive scheduled full-target days required on a habit to reach a Shield milestone (set to 2 for testing). */
export const SHIELD_EARN_STREAK_DAYS = 2;
/** Number of qualifying habit streak milestones required to earn +1 central Shield. */
export const SHIELD_MILESTONES_PER_SHIELD = 2;
/** Maximum number of central Shields that can be held at any one time. */
export const MAX_SHIELDS = 8;

export const MOOD_HABIT_ID = '__mood_habit__';
export const MOOD_HABIT_NAME = 'Log Mood';
export const MOOD_HABIT_DEFAULT_TARGET = 1;
export const MOOD_HABIT_DEFAULT_CATEGORY = 'Mental Well-being';

export const MIGRAINE_HABIT_ID = '__migraine_habit__';
export const MIGRAINE_HABIT_NAME = 'Log Migraine';
export const MIGRAINE_HABIT_DEFAULT_TARGET = 1;
export const MIGRAINE_HABIT_DEFAULT_CATEGORY = 'Health';

export function isMoodHabit(habit: Pick<Habit, 'id' | 'systemKind'>): boolean {
  return habit.systemKind === 'mood' || habit.id === MOOD_HABIT_ID;
}

export function isMigraineHabit(habit: Pick<Habit, 'id' | 'systemKind'>): boolean {
  return habit.systemKind === 'migraine' || habit.id === MIGRAINE_HABIT_ID;
}

export function isSystemHabit(habit: Pick<Habit, 'id' | 'systemKind'>): boolean {
  return isMoodHabit(habit) || isMigraineHabit(habit);
}

export function categoryFilterValue(category: string): string {
  return `${CATEGORY_FILTER_PREFIX}${category}`;
}
