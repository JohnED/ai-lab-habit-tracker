import { useState } from 'react';
import {
  CATEGORY_FILTER_PREFIX,
  UNCATEGORIZED_FILTER_VALUE,
  addDays,
  categoryFilterValue,
  formatDisplayDate,
  getDaySummary,
  getHabitStatusOnDate,
  getHeatmapDays,
  getWeekday,
  type DateKey,
  type DaySummary,
  type TrackerState,
} from '../domain/habits';
import styles from './VisualSummary.module.css';

export const HEATMAP_DAYS = 84;

interface VisualSummaryProps {
  state: TrackerState;
  date: DateKey;
  today: DateKey;
  onSelectDate: (date: DateKey) => void;
}

export function describeSummary(day: DaySummary): string {
  const label = formatDisplayDate(day.date);
  if (day.level === 'unscheduled') return `${label}: nothing scheduled`;
  return `${label}: ${day.completed} / ${day.target} completed`;
}

function ProgressRing({ completed, target }: { completed: number; target: number }) {
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const ratio = target === 0 ? 0 : Math.min(completed / target, 1);
  const pct = Math.round(ratio * 100);
  return (
    <div className={styles.ringWrap}>
      <svg
        className={styles.ring}
        viewBox="0 0 100 100"
        role="img"
        aria-label={target === 0 ? 'Nothing scheduled' : `${completed} of ${target} done (${pct}%)`}
      >
        <circle className={styles.ringTrack} cx="50" cy="50" r={radius} />
        <circle
          className={styles.ringValue}
          cx="50"
          cy="50"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
          transform="rotate(-90 50 50)"
        />
      </svg>
      <div className={styles.ringText}>
        <span className={styles.ringCount} data-testid="day-counter">
          {completed} / {target}
        </span>
        <span className={styles.ringPct}>{target === 0 ? 'Rest day' : `${pct}%`}</span>
      </div>
    </div>
  );
}

export function VisualSummary({ state, date, today, onSelectDate }: VisualSummaryProps) {
  const [filter, setFilter] = useState('all');
  const [hovered, setHovered] = useState<DaySummary | null>(null);

  const hasUncategorized = state.habits.some((h) => !h.category);
  const validFilter = (() => {
    if (filter === 'all') return true;
    if (filter === UNCATEGORIZED_FILTER_VALUE) return hasUncategorized;
    if (filter.startsWith(CATEGORY_FILTER_PREFIX)) {
      const cat = filter.slice(CATEGORY_FILTER_PREFIX.length);
      return state.categories.includes(cat);
    }
    return state.habits.some((h) => h.id === filter);
  })();
  // Fall back to "all" if the filtered habit/category is no longer available.
  const activeFilter = validFilter ? filter : 'all';

  const day = getDaySummary(state, date, 'all');
  const days = getHeatmapDays(state, today, HEATMAP_DAYS, activeFilter);
  const leadingBlanks = getWeekday(addDays(today, -(HEATMAP_DAYS - 1)));
  const shown = hovered ?? days.find((d) => d.date === date) ?? null;

  return (
    <section className={styles.summary} aria-label="Visual summary">
      <ProgressRing completed={day.completed} target={day.target} />

      <div className={styles.heatmapBlock}>
        <div className={styles.heatmapHeader}>
          <h2 className={styles.heading}>Last 12 weeks</h2>
          <label className={styles.filter}>
            <span className="sr-only">Heatmap filter</span>
            <select value={activeFilter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">All Habits</option>
              <optgroup label="Categories">
                {state.categories.map((cat) => (
                  <option key={cat} value={categoryFilterValue(cat)}>
                    {cat}
                  </option>
                ))}
                {hasUncategorized && (
                  <option value={UNCATEGORIZED_FILTER_VALUE}>Uncategorized</option>
                )}
              </optgroup>
              {state.habits.length > 0 && (
                <optgroup label="Habits">
                  {state.habits.map((h) => {
                    const status = getHabitStatusOnDate(h, today);
                    const suffix =
                      status === 'paused' ? ' (Paused)' : status === 'ended' ? ' (Ended)' : '';
                    return (
                      <option key={h.id} value={h.id}>
                        {h.name}
                        {suffix}
                      </option>
                    );
                  })}
                </optgroup>
              )}
            </select>
          </label>
        </div>

        <div className={styles.grid} role="grid" aria-label="Completion heatmap">
          {Array.from({ length: leadingBlanks }, (_, i) => (
            <span key={`blank-${i}`} className={styles.blank} aria-hidden="true" />
          ))}
          {days.map((d) => (
            <button
              key={d.date}
              type="button"
              role="gridcell"
              className={styles.cell}
              data-level={d.level}
              data-date={d.date}
              aria-label={describeSummary(d)}
              aria-selected={d.date === date}
              title={describeSummary(d)}
              onClick={() => onSelectDate(d.date)}
              onMouseEnter={() => setHovered(d)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(d)}
              onBlur={() => setHovered(null)}
            />
          ))}
        </div>

        <p className={styles.tooltip} role="status" aria-live="polite">
          {shown ? describeSummary(shown) : '\u00a0'}
        </p>

        <div className={styles.legend} aria-hidden="true">
          <span>Less</span>
          {(['unscheduled', 'zero', 'low', 'mid', 'full'] as const).map((level) => (
            <span key={level} className={styles.legendCell} data-level={level} />
          ))}
          <span>More</span>
        </div>
      </div>
    </section>
  );
}
