import { useCallback, useState, type DragEvent } from 'react';
import type { Habit } from '../domain/habits';

interface UseDragReorderOptions {
  habits: Habit[];
  grouped: boolean;
  onReorder?: (sourceHabitId: string, targetHabitId: string) => void;
}

export interface DragHandlers {
  isDragging: boolean;
  isDropTarget: boolean;
  onDragStart: (e: DragEvent<HTMLLIElement>) => void;
  onDragOver: (e: DragEvent<HTMLLIElement>) => void;
  onDragLeave: () => void;
  onDrop: (e: DragEvent<HTMLLIElement>) => void;
  onDragEnd: () => void;
}

export function useDragReorder({ habits, grouped, onReorder }: UseDragReorderOptions) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);

  const canDropOn = useCallback(
    (sourceId: string | null, target: Habit): boolean => {
      if (!onReorder || !sourceId || sourceId === target.id) return false;
      if (!grouped) return true;
      const sourceHabit = habits.find((h) => h.id === sourceId);
      return Boolean(sourceHabit && (sourceHabit.category ?? '') === (target.category ?? ''));
    },
    [grouped, habits, onReorder]
  );

  const getDragProps = useCallback(
    (habit: Habit): DragHandlers => ({
      isDragging: draggedId === habit.id,
      isDropTarget: dropTargetId === habit.id,
      onDragStart: (e) => {
        setDraggedId(habit.id);
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', habit.id);
        }
      },
      onDragOver: (e) => {
        const sourceId = draggedId || e.dataTransfer?.getData('text/plain') || null;
        if (!canDropOn(sourceId, habit)) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        if (dropTargetId !== habit.id) setDropTargetId(habit.id);
      },
      onDragLeave: () => {
        if (dropTargetId === habit.id) setDropTargetId(null);
      },
      onDrop: (e) => {
        e.preventDefault();
        const sourceId = draggedId || e.dataTransfer?.getData('text/plain') || null;
        if (canDropOn(sourceId, habit) && sourceId && onReorder) {
          onReorder(sourceId, habit.id);
        }
        setDraggedId(null);
        setDropTargetId(null);
      },
      onDragEnd: () => {
        setDraggedId(null);
        setDropTargetId(null);
      },
    }),
    [canDropOn, draggedId, dropTargetId, onReorder]
  );

  return { getDragProps };
}
