import { addDays, formatDisplayDate, type DateKey } from '../domain/habits';
import type { Theme } from '../hooks/useTheme';
import styles from './DateNav.module.css';

interface DateNavProps {
  date: DateKey;
  today: DateKey;
  onChange: (date: DateKey) => void;
  onNewHabit: () => void;
  theme?: Theme;
  onToggleTheme?: () => void;
}

export function DateNav({
  date,
  today,
  onChange,
  onNewHabit,
  theme = 'light',
  onToggleTheme,
}: DateNavProps) {
  const isToday = date >= today;
  return (
    <header className={styles.header}>
      <div className={styles.brandRow}>
        <h1 className={styles.title}>Habit Tracker</h1>
        <div className={styles.headerActions}>
          {onToggleTheme && (
            <button
              type="button"
              className={styles.themeToggle}
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-pressed={theme === 'dark'}
            >
              {theme === 'dark' ? '☀ Light' : '☾ Dark'}
            </button>
          )}
          <button type="button" className={styles.newHabit} onClick={onNewHabit}>
            + New Habit
          </button>
        </div>
      </div>
      <nav className={styles.nav} aria-label="Date navigation">
        <button
          type="button"
          className={styles.navButton}
          onClick={() => onChange(addDays(date, -1))}
        >
          &lt; Prev
        </button>
        <div className={styles.current}>
          <span className={styles.dateLabel} data-testid="selected-date">
            {formatDisplayDate(date)}
          </span>
          {isToday && <span className={styles.todayBadge}>Today</span>}
        </div>
        <button
          type="button"
          className={styles.navButton}
          onClick={() => onChange(today)}
          disabled={isToday}
        >
          Today
        </button>
        <button
          type="button"
          className={styles.navButton}
          onClick={() => onChange(addDays(date, 1) > today ? today : addDays(date, 1))}
          disabled={isToday}
        >
          Next &gt;
        </button>
      </nav>
    </header>
  );
}
