import { isDateKey } from './dates';
import { isRecord } from './guards';
import { err, ok, type DateKey, type DateOverride, type Result } from './types';

export interface RawDateOverride {
  kind: 'skip' | 'add';
  sourceDate?: DateKey;
  targetDate?: DateKey;
  isBonus?: boolean;
  isUserSkip?: boolean;
  useShield?: boolean;
}

export function isSkipOverride(
  override: DateOverride | undefined
): override is Extract<DateOverride, { kind: 'moved-out' | 'user-skip' }> {
  return override?.kind === 'moved-out' || override?.kind === 'user-skip';
}

export function isAddOverride(
  override: DateOverride | undefined
): override is Extract<DateOverride, { kind: 'moved-in' | 'bonus' }> {
  return override?.kind === 'moved-in' || override?.kind === 'bonus';
}

/**
 * Validates and decodes a persisted wire override into the strict 4-variant
 * `DateOverride` union, rejecting malformed types and contradictory flags
 * consistent with Postgres `habit_overrides_kind_consistency_chk`.
 */
export function parseDateOverride(value: unknown, key: string): Result<DateOverride> {
  if (!isRecord(value)) {
    return err(`Override for "${key}" must be an object.`);
  }
  if (value.kind !== 'skip' && value.kind !== 'add') {
    return err(`Override for "${key}" has an invalid kind.`);
  }
  if (value.sourceDate !== undefined && !isDateKey(value.sourceDate)) {
    return err(`Override for "${key}" has an invalid sourceDate.`);
  }
  if (value.targetDate !== undefined && !isDateKey(value.targetDate)) {
    return err(`Override for "${key}" has an invalid targetDate.`);
  }
  if (value.isBonus !== undefined && typeof value.isBonus !== 'boolean') {
    return err(`Override for "${key}" has a non-boolean isBonus flag.`);
  }
  if (value.isUserSkip !== undefined && typeof value.isUserSkip !== 'boolean') {
    return err(`Override for "${key}" has a non-boolean isUserSkip flag.`);
  }
  if (value.useShield !== undefined && typeof value.useShield !== 'boolean') {
    return err(`Override for "${key}" has a non-boolean useShield flag.`);
  }

  if (value.kind === 'skip') {
    if (value.isBonus === true) {
      return err(`Override for "${key}" cannot combine kind "skip" with isBonus.`);
    }
    if (value.sourceDate !== undefined) {
      return err(`Override for "${key}" cannot combine kind "skip" with sourceDate.`);
    }
    if (value.isUserSkip === true) {
      if (value.targetDate !== undefined) {
        return err(`Override for "${key}" cannot combine isUserSkip with targetDate.`);
      }
      return ok({
        kind: 'user-skip',
        ...(value.useShield === true ? { useShield: true } : {}),
      });
    }
    if (value.useShield === true) {
      return err(`Override for "${key}" cannot set useShield without isUserSkip.`);
    }
    return ok({
      kind: 'moved-out',
      ...(value.targetDate !== undefined ? { targetDate: value.targetDate } : {}),
    });
  }

  if (value.isUserSkip === true) {
    return err(`Override for "${key}" cannot combine kind "add" with isUserSkip.`);
  }
  if (value.useShield === true) {
    return err(`Override for "${key}" cannot combine kind "add" with useShield.`);
  }
  if (value.targetDate !== undefined) {
    return err(`Override for "${key}" cannot combine kind "add" with targetDate.`);
  }
  if (value.isBonus === true) {
    if (value.sourceDate !== undefined) {
      return err(`Override for "${key}" cannot combine isBonus with sourceDate.`);
    }
    return ok({ kind: 'bonus' });
  }
  return ok({
    kind: 'moved-in',
    ...(value.sourceDate !== undefined ? { sourceDate: value.sourceDate } : {}),
  });
}

/**
 * Encodes a strict `DateOverride` union variant back to the backwards-compatible
 * v1 wire shape (`{ kind: 'skip' | 'add', ... }`).
 */
export function serializeDateOverride(override: DateOverride): RawDateOverride {
  switch (override.kind) {
    case 'moved-out':
      return {
        kind: 'skip',
        ...(override.targetDate ? { targetDate: override.targetDate } : {}),
      };
    case 'user-skip':
      return {
        kind: 'skip',
        isUserSkip: true,
        ...(override.useShield ? { useShield: true } : {}),
      };
    case 'moved-in':
      return {
        kind: 'add',
        isBonus: false,
        ...(override.sourceDate ? { sourceDate: override.sourceDate } : {}),
      };
    case 'bonus':
      return {
        kind: 'add',
        isBonus: true,
      };
    default: {
      const _exhaustive: never = override;
      return _exhaustive;
    }
  }
}

export function serializeOverrides(
  overrides: Record<string, DateOverride>
): Record<string, RawDateOverride> {
  const result: Record<string, RawDateOverride> = {};
  for (const [key, override] of Object.entries(overrides)) {
    result[key] = serializeDateOverride(override);
  }
  return result;
}
