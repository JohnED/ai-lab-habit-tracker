import {
  MAX_FUTURE_DAYS,
  MAX_SHIELDS,
  SHIELD_EARN_STREAK_DAYS,
  SHIELD_MILESTONES_PER_SHIELD,
  addDays,
  formatDisplayDate,
  type DateKey,
} from '../domain/habits';
import type { Theme } from '../hooks/useTheme';
import styles from './DateNav.module.css';

interface DateNavProps {
  date: DateKey;
  today: DateKey;
  maxDate?: DateKey;
  shieldCount?: number;
  onChange: (date: DateKey) => void;
  onNewHabit: () => void;
  theme?: Theme;
  onToggleTheme?: () => void;
  onOpenBackup?: () => void;
}

export function DateNav({
  date,
  today,
  maxDate = addDays(today, MAX_FUTURE_DAYS),
  shieldCount,
  onChange,
  onNewHabit,
  theme = 'light',
  onToggleTheme,
  onOpenBackup,
}: DateNavProps) {
  const isToday = date === today;
  const isFuture = date > today;
  const isAtMaxDate = date >= maxDate;
  return (
    <header className={styles.header}>
      <div className={styles.brandRow}>
        <h1 className={styles.title}>Habit Tracker</h1>
        <div className={styles.headerActions}>
          {shieldCount !== undefined && (
            <span
              className={styles.shieldBadge}
              role="img"
              data-testid="shield-pool"
              aria-label={`${shieldCount} of ${MAX_SHIELDS} shields available`}
              title={`Earn +1 shield for every ${SHIELD_MILESTONES_PER_SHIELD} habit milestones (${SHIELD_EARN_STREAK_DAYS} consecutive full days each, max ${MAX_SHIELDS}). Auto-protects missed days.`}
            >
              🛡 {shieldCount} / {MAX_SHIELDS}
            </span>
          )}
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
          {onOpenBackup && (
            <button type="button" className={styles.backupButton} onClick={onOpenBackup}>
              Backup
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
          {isFuture && <span className={styles.upcomingBadge}>Upcoming</span>}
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
          onClick={() => onChange(addDays(date, 1) > maxDate ? maxDate : addDays(date, 1))}
          disabled={isAtMaxDate}
        >
          Next &gt;
        </button>
      </nav>
    </header>
  );
}
