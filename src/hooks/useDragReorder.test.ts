import { act, renderHook } from '@testing-library/react';
import type { DragEvent } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { Habit } from '../domain/habits';
import { useDragReorder } from './useDragReorder';

function makeDragEvent(id: string): DragEvent<HTMLLIElement> {
  return {
    preventDefault: vi.fn(),
    dataTransfer: {
      effectAllowed: 'move',
      dropEffect: 'move',
      setData: vi.fn(),
      getData: () => id,
    },
  } as unknown as DragEvent<HTMLLIElement>;
}

const habits: Habit[] = [
  {
    id: 'run',
    name: 'Run',
    targetPerDay: 1,
    weekdays: [1, 3, 5],
    createdAt: '2026-12-01',
    category: 'Fitness',
  },
  {
    id: 'stretch',
    name: 'Stretch',
    targetPerDay: 1,
    weekdays: [1, 3, 5],
    createdAt: '2026-12-01',
    category: 'Fitness',
  },
  {
    id: 'water',
    name: 'Water',
    targetPerDay: 4,
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    createdAt: '2026-12-01',
    category: 'Health',
  },
];

describe('useDragReorder', () => {
  it('reorders within the same category when grouped and ignores cross-category drops', () => {
    const onReorder = vi.fn();
    const { result } = renderHook(() => useDragReorder({ habits, grouped: true, onReorder }));

    act(() => {
      result.current.getDragProps(habits[0]).onDragStart(makeDragEvent('run'));
    });

    const crossDrop = makeDragEvent('run');
    act(() => {
      result.current.getDragProps(habits[2]).onDragOver(crossDrop);
      result.current.getDragProps(habits[2]).onDrop(crossDrop);
    });
    expect(crossDrop.preventDefault).toHaveBeenCalledTimes(1);
    expect(onReorder).not.toHaveBeenCalled();

    act(() => {
      result.current.getDragProps(habits[0]).onDragStart(makeDragEvent('run'));
    });
    const sameDrop = makeDragEvent('run');
    act(() => {
      result.current.getDragProps(habits[1]).onDrop(sameDrop);
    });
    expect(onReorder).toHaveBeenCalledWith('run', 'stretch');
  });
});
