import { describe, expect, it } from 'vitest';
import {
  addDays,
  belongsToHabit,
  entryKey,
  extractDateFromKey,
  extractHabitIdFromKey,
  formatLocalDate,
  getDateRange,
  getTodayKey,
  getWeekday,
  isDateKey,
  parseLocalDate,
} from './dates';

describe('dates domain helpers', () => {
  it('validates real Gregorian calendar dates and rejects impossible dates', () => {
    expect(isDateKey('2026-01-01')).toBe(true);
    expect(isDateKey('2024-02-29')).toBe(true); // leap year
    expect(isDateKey('2000-02-29')).toBe(true); // 400-year leap year
    expect(isDateKey('2026-12-31')).toBe(true);

    // Impossible calendar dates
    expect(isDateKey('2026-02-29')).toBe(false); // non-leap year
    expect(isDateKey('1900-02-29')).toBe(false); // century non-leap year
    expect(isDateKey('2026-02-31')).toBe(false);
    expect(isDateKey('2026-04-31')).toBe(false);
    expect(isDateKey('2026-13-01')).toBe(false);
    expect(isDateKey('2026-00-10')).toBe(false);
    expect(isDateKey('2026-01-00')).toBe(false);

    // Wrong formats and types
    expect(isDateKey('2026-1-01')).toBe(false);
    expect(isDateKey('2026/01/01')).toBe(false);
    expect(isDateKey('2026-01-01T00:00:00Z')).toBe(false);
    expect(isDateKey('')).toBe(false);
    expect(isDateKey(null)).toBe(false);
    expect(isDateKey(20260101)).toBe(false);
  });

  it('formats local dates without UTC drift at late-night local timestamps', () => {
    const lateNight = new Date(2026, 2, 15, 23, 59, 59, 999);
    const earlyMorning = new Date(2026, 2, 16, 0, 0, 0, 1);
    expect(formatLocalDate(lateNight)).toBe('2026-03-15');
    expect(getTodayKey(lateNight)).toBe('2026-03-15');
    expect(formatLocalDate(earlyMorning)).toBe('2026-03-16');
  });

  it('handles multi-colon habit IDs in composite entry keys', () => {
    const key = entryKey('org:habit:v2', '2026-05-10');
    expect(key).toBe('org:habit:v2:2026-05-10');
    expect(extractHabitIdFromKey(key)).toBe('org:habit:v2');
    expect(extractDateFromKey(key)).toBe('2026-05-10');
    expect(belongsToHabit(key, 'org:habit:v2')).toBe(true);
    expect(belongsToHabit(key, 'org:habit')).toBe(false);
    expect(extractHabitIdFromKey('no-colon')).toBe('');
    expect(extractDateFromKey('no-colon')).toBe('');
  });

  it('computes addDays, getWeekday, and getDateRange safely including zero/negative counts', () => {
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(getWeekday('2026-03-02')).toBe(1); // Monday
    expect(parseLocalDate('2026-03-02').getHours()).toBe(12);

    expect(getDateRange('2026-03-10', 0)).toEqual([]);
    expect(getDateRange('2026-03-10', -5)).toEqual([]);
    expect(getDateRange('2026-03-10', 3)).toEqual(['2026-03-08', '2026-03-09', '2026-03-10']);
  });
});
