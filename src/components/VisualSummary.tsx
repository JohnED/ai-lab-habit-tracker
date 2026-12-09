import { useMemo, useState } from 'react';
import {
  ALL_FILTER,
  CATEGORY_FILTER_PREFIX,
  DEFAULT_HEATMAP_DAYS,
  UNCATEGORIZED_FILTER_VALUE,
  UNCATEGORIZED_LABEL,
  addDays,
  categoryFilterValue,
  describeHabitStatus,
  describeSummary,
  getDaySummary,
  getHeatmapDays,
  getWeekday,
  type DateKey,
  type DaySummary,
  type TrackerState,
} from '../domain/habits';
import styles from './VisualSummary.module.css';

interface VisualSummaryProps {
  state: TrackerState;
  date: DateKey;
  today: DateKey;
  onSelectDate: (date: DateKey) => void;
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
  const [filter, setFilter] = useState(ALL_FILTER);
  const [hovered, setHovered] = useState<DaySummary | null>(null);

  const hasUncategorized = useMemo(() => state.habits.some((h) => !h.category), [state.habits]);

  const activeFilter = useMemo(() => {
    if (filter === ALL_FILTER) return ALL_FILTER;
    if (filter === UNCATEGORIZED_FILTER_VALUE) {
      return hasUncategorized ? filter : ALL_FILTER;
    }
    if (filter.startsWith(CATEGORY_FILTER_PREFIX)) {
      const cat = filter.slice(CATEGORY_FILTER_PREFIX.length);
      return state.categories.includes(cat) ? filter : ALL_FILTER;
    }
    return state.habits.some((h) => h.id === filter) ? filter : ALL_FILTER;
  }, [filter, hasUncategorized, state.categories, state.habits]);

  const day = useMemo(() => getDaySummary(state, date, ALL_FILTER), [state, date]);
  const days = useMemo(
    () => getHeatmapDays(state, today, DEFAULT_HEATMAP_DAYS, activeFilter),
    [state, today, activeFilter]
  );

  const weeks = useMemo(() => {
    const leadingBlanks = getWeekday(addDays(today, -(DEFAULT_HEATMAP_DAYS - 1)));
    const cells: Array<DaySummary | null> = [
      ...Array.from({ length: leadingBlanks }, () => null),
      ...days,
    ];
    const chunks: Array<Array<DaySummary | null>> = [];
    for (let i = 0; i < cells.length; i += 7) {
      chunks.push(cells.slice(i, i + 7));
    }
    return chunks;
  }, [days, today]);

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
              <option value={ALL_FILTER}>All Habits</option>
              <optgroup label="Categories">
                {state.categories.map((cat) => (
                  <option key={cat} value={categoryFilterValue(cat)}>
                    {cat}
                  </option>
                ))}
                {hasUncategorized && (
                  <option value={UNCATEGORIZED_FILTER_VALUE}>{UNCATEGORIZED_LABEL}</option>
                )}
              </optgroup>
              {state.habits.length > 0 && (
                <optgroup label="Habits">
                  {state.habits.map((h) => {
                    const { suffix } = describeHabitStatus(h, today);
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
          {weeks.map((week, weekIdx) => (
            <div key={weekIdx} role="row" className={styles.gridRow}>
              {week.map((d, dayIdx) =>
                d === null ? (
                  <span
                    key={`blank-${weekIdx}-${dayIdx}`}
                    className={styles.blank}
                    aria-hidden="true"
                  />
                ) : (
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
                )
              )}
            </div>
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
