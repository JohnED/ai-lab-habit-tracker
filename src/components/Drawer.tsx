import { useId, useState, type ReactNode } from 'react';
import styles from './Drawer.module.css';

interface DrawerProps {
  title: string;
  count: number;
  listLabel: string;
  children: ReactNode;
}

export function Drawer({ title, count, listLabel, children }: DrawerProps) {
  const [open, setOpen] = useState(false);
  const listId = useId();

  return (
    <div className={styles.drawer}>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? '▾' : '▸'} {title} ({count})
      </button>
      {open && (
        <ul id={listId} className={styles.list} aria-label={listLabel}>
          {children}
        </ul>
      )}
    </div>
  );
}
