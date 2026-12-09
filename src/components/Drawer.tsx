import { useState, type ReactNode } from 'react';
import styles from './Drawer.module.css';

interface DrawerProps {
  title: string;
  count: number;
  listLabel: string;
  children: ReactNode;
}

export function Drawer({ title, count, listLabel, children }: DrawerProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className={styles.drawer}>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? '▾' : '▸'} {title} ({count})
      </button>
      {open && (
        <ul className={styles.list} aria-label={listLabel}>
          {children}
        </ul>
      )}
    </div>
  );
}
