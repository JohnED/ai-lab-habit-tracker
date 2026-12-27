import { describe, expect, it } from 'vitest';
import {
  isAddOverride,
  isSkipOverride,
  parseDateOverride,
  serializeDateOverride,
  serializeOverrides,
} from './overrides';
import type { DateOverride } from './types';

describe('DateOverride codec', () => {
  it('parses and round-trips all four valid variants', () => {
    const cases: Array<{ raw: unknown; expected: DateOverride; serialized: unknown }> = [
      {
        raw: { kind: 'skip', targetDate: '2026-12-10' },
        expected: { kind: 'moved-out', targetDate: '2026-12-10' },
        serialized: { kind: 'skip', targetDate: '2026-12-10' },
      },
      {
        raw: { kind: 'skip' },
        expected: { kind: 'moved-out' },
        serialized: { kind: 'skip' },
      },
      {
        raw: { kind: 'skip', isUserSkip: true },
        expected: { kind: 'user-skip' },
        serialized: { kind: 'skip', isUserSkip: true },
      },
      {
        raw: { kind: 'skip', isUserSkip: true, useShield: true },
        expected: { kind: 'user-skip', useShield: true },
        serialized: { kind: 'skip', isUserSkip: true, useShield: true },
      },
      {
        raw: { kind: 'add', isBonus: false, sourceDate: '2026-12-09' },
        expected: { kind: 'moved-in', sourceDate: '2026-12-09' },
        serialized: { kind: 'add', isBonus: false, sourceDate: '2026-12-09' },
      },
      {
        raw: { kind: 'add' },
        expected: { kind: 'moved-in' },
        serialized: { kind: 'add', isBonus: false },
      },
      {
        raw: { kind: 'add', isBonus: true },
        expected: { kind: 'bonus' },
        serialized: { kind: 'add', isBonus: true },
      },
    ];

    for (const c of cases) {
      const parsed = parseDateOverride(c.raw, 'h1:2026-12-09');
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) continue;
      expect(parsed.value).toEqual(c.expected);
      expect(serializeDateOverride(parsed.value)).toEqual(c.serialized);
    }
  });

  it('rejects non-objects, invalid kinds, and invalid field types', () => {
    expect(parseDateOverride(null, 'h1:2026-12-09').ok).toBe(false);
    expect(parseDateOverride('skip', 'h1:2026-12-09').ok).toBe(false);
    expect(parseDateOverride({ kind: 'moved-out' }, 'h1:2026-12-09').ok).toBe(false);
    expect(parseDateOverride({ kind: 'skip', targetDate: '2026-12' }, 'h1:2026-12-09').ok).toBe(
      false
    );
    expect(parseDateOverride({ kind: 'add', sourceDate: 'bad' }, 'h1:2026-12-09').ok).toBe(false);
    expect(parseDateOverride({ kind: 'add', isBonus: 'yes' }, 'h1:2026-12-09').ok).toBe(false);
    expect(parseDateOverride({ kind: 'skip', isUserSkip: 1 }, 'h1:2026-12-09').ok).toBe(false);
    expect(parseDateOverride({ kind: 'skip', useShield: 'true' }, 'h1:2026-12-09').ok).toBe(false);
  });

  it('rejects contradictory wire flag combinations', () => {
    expect(parseDateOverride({ kind: 'skip', isBonus: true }, 'h1:2026-12-09').ok).toBe(false);
    expect(parseDateOverride({ kind: 'skip', sourceDate: '2026-12-08' }, 'h1:2026-12-09').ok).toBe(
      false
    );
    expect(
      parseDateOverride(
        { kind: 'skip', isUserSkip: true, targetDate: '2026-12-10' },
        'h1:2026-12-09'
      ).ok
    ).toBe(false);
    expect(parseDateOverride({ kind: 'skip', useShield: true }, 'h1:2026-12-09').ok).toBe(false);
    expect(parseDateOverride({ kind: 'add', isUserSkip: true }, 'h1:2026-12-09').ok).toBe(false);
    expect(parseDateOverride({ kind: 'add', useShield: true }, 'h1:2026-12-09').ok).toBe(false);
    expect(parseDateOverride({ kind: 'add', targetDate: '2026-12-10' }, 'h1:2026-12-09').ok).toBe(
      false
    );
    expect(
      parseDateOverride({ kind: 'add', isBonus: true, sourceDate: '2026-12-08' }, 'h1:2026-12-09')
        .ok
    ).toBe(false);
  });

  it('provides accurate skip/add predicates and batch serialization', () => {
    expect(isSkipOverride({ kind: 'moved-out' })).toBe(true);
    expect(isSkipOverride({ kind: 'user-skip' })).toBe(true);
    expect(isSkipOverride({ kind: 'moved-in' })).toBe(false);
    expect(isSkipOverride({ kind: 'bonus' })).toBe(false);
    expect(isSkipOverride(undefined)).toBe(false);

    expect(isAddOverride({ kind: 'moved-in' })).toBe(true);
    expect(isAddOverride({ kind: 'bonus' })).toBe(true);
    expect(isAddOverride({ kind: 'moved-out' })).toBe(false);
    expect(isAddOverride({ kind: 'user-skip' })).toBe(false);
    expect(isAddOverride(undefined)).toBe(false);

    expect(
      serializeOverrides({
        'h1:2026-12-09': { kind: 'moved-out', targetDate: '2026-12-10' },
        'h1:2026-12-10': { kind: 'moved-in', sourceDate: '2026-12-09' },
        'h1:2026-12-11': { kind: 'bonus' },
        'h1:2026-12-12': { kind: 'user-skip', useShield: true },
      })
    ).toEqual({
      'h1:2026-12-09': { kind: 'skip', targetDate: '2026-12-10' },
      'h1:2026-12-10': { kind: 'add', isBonus: false, sourceDate: '2026-12-09' },
      'h1:2026-12-11': { kind: 'add', isBonus: true },
      'h1:2026-12-12': { kind: 'skip', isUserSkip: true, useShield: true },
    });
  });
});
