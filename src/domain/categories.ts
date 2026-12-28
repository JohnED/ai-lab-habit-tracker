import {
  UNCATEGORIZED_GROUP_KEY,
  UNCATEGORIZED_LABEL,
  err,
  ok,
  type CategoryGroup,
  type Habit,
  type StateResult,
  type TrackerState,
} from './types';

export const MAX_CATEGORY_NAME_LENGTH = 120;

export function validateCategoryName(rawName: string): string | null {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return 'Category name is required.';
  }
  if (trimmed.length > MAX_CATEGORY_NAME_LENGTH) {
    return `Category name must be ${MAX_CATEGORY_NAME_LENGTH} characters or fewer.`;
  }
  return null;
}

export function addCategory(state: TrackerState, rawName: string): StateResult<string> {
  const error = validateCategoryName(rawName);
  if (error) {
    return { state, result: err(error) };
  }
  const trimmed = rawName.trim();
  const existing = state.categories.find((c) => c.toLowerCase() === trimmed.toLowerCase());
  if (existing) {
    return { state, result: ok(existing) };
  }
  return {
    state: {
      ...state,
      categories: [...state.categories, trimmed],
    },
    result: ok(trimmed),
  };
}

export function resolveOptionalCategory(
  state: TrackerState,
  rawCategory: string | undefined
): { state: TrackerState; category?: string } {
  const trimmed = rawCategory?.trim();
  if (!trimmed) {
    return { state };
  }
  const { state: nextState, result } = addCategory(state, trimmed);
  return result.ok ? { state: nextState, category: result.value } : { state };
}

export function canonicalizeCategoryName(
  rawCategory: string | undefined,
  canonicalByLower: Map<string, string>
): string | undefined {
  const trimmed = rawCategory?.trim();
  if (!trimmed) return undefined;
  return canonicalByLower.get(trimmed.toLowerCase()) ?? trimmed;
}

export function canonicalizeCategories(
  categories: readonly string[],
  habits: readonly Habit[]
): { categories: string[]; habits: Habit[] } {
  const byLower = new Map<string, string>();
  const normalizedCategories: string[] = [];

  const pushUnique = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (byLower.has(key)) return;
    byLower.set(key, trimmed);
    normalizedCategories.push(trimmed);
  };

  for (const cat of categories) {
    pushUnique(cat);
  }
  for (const habit of habits) {
    if (habit.category) {
      pushUnique(habit.category);
    }
  }

  let habitsChanged = false;
  const normalizedHabits = habits.map((habit) => {
    if (!habit.category) return habit;
    const canonical = canonicalizeCategoryName(habit.category, byLower);
    if (canonical === habit.category) return habit;
    habitsChanged = true;
    return { ...habit, category: canonical };
  });

  return {
    categories: normalizedCategories,
    habits: habitsChanged ? normalizedHabits : [...habits],
  };
}

export function groupByCategory(habits: Habit[], categoryOrder: string[]): CategoryGroup[] {
  const buckets = new Map<string, Habit[]>();
  const uncategorized: Habit[] = [];

  for (const habit of habits) {
    if (habit.category) {
      const list = buckets.get(habit.category) ?? [];
      list.push(habit);
      buckets.set(habit.category, list);
    } else {
      uncategorized.push(habit);
    }
  }

  const groups: CategoryGroup[] = [];
  for (const category of categoryOrder) {
    const list = buckets.get(category);
    if (list && list.length > 0) {
      groups.push({ key: category, label: category, habits: list });
      buckets.delete(category);
    }
  }

  for (const category of Array.from(buckets.keys()).sort()) {
    const list = buckets.get(category)!;
    groups.push({ key: category, label: category, habits: list });
  }

  if (uncategorized.length > 0) {
    groups.push({
      key: UNCATEGORIZED_GROUP_KEY,
      label: UNCATEGORIZED_LABEL,
      habits: uncategorized,
    });
  }

  return groups;
}
