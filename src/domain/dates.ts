import type { DateKey } from './types';

export const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDateKey(value: unknown): value is DateKey {
  return typeof value === 'string' && DATE_KEY_RE.test(value);
}

export function entryKey(habitId: string, date: DateKey): string {
  return `${habitId}:${date}`;
}

export function extractHabitIdFromKey(key: string): string {
  const sep = key.lastIndexOf(':');
  return sep === -1 ? '' : key.slice(0, sep);
}

export function extractDateFromKey(key: string): string {
  const sep = key.lastIndexOf(':');
  return sep === -1 ? '' : key.slice(sep + 1);
}

export function belongsToHabit(key: string, habitId: string): boolean {
  return extractHabitIdFromKey(key) === habitId;
}

export function formatLocalDate(date: Date): DateKey {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDate(dateKey: DateKey): Date {
  const [yearStr, monthStr, dayStr] = dateKey.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  // Noon local avoids DST midnight boundary jumps when adding/subtracting days.
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function getTodayKey(now: Date = new Date()): DateKey {
  return formatLocalDate(now);
}

export function getWeekday(dateKey: DateKey): number {
  return parseLocalDate(dateKey).getDay();
}

export function addDays(dateKey: DateKey, delta: number): DateKey {
  const date = parseLocalDate(dateKey);
  date.setDate(date.getDate() + delta);
  return formatLocalDate(date);
}

export function getDateRange(endDate: DateKey, totalDays: number): DateKey[] {
  if (totalDays <= 0) {
    return [];
  }
  const result: DateKey[] = [];
  for (let offset = totalDays - 1; offset >= 0; offset -= 1) {
    result.push(addDays(endDate, -offset));
  }
  return result;
}

export function formatDisplayDate(dateKey: DateKey): string {
  return parseLocalDate(dateKey).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
