import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import {
  ALL_FILTER,
  CATEGORY_FILTER_PREFIX,
  DEFAULT_HEATMAP_DAYS,
  MIGRAINE_TREND_DAYS,
  MOOD_TREND_DAYS,
  STRESS_TREND_DAYS,
  SUMATRIPTAN_DAILY_MAX_MG,
  UNCATEGORIZED_FILTER_VALUE,
  UNCATEGORIZED_LABEL,
  addDays,
  categoryFilterValue,
  createEmptyMigraineState,
  createEmptyMoodState,
  createEmptyStressState,
  describeHabitStatus,
  describeMedicationDay,
  describeMigraineDay,
  describeMoodDay,
  describeStressDay,
  describeSummary,
  getDaySummary,
  getHeatmapDays,
  getMedicationTrendDays,
  getMigraineTrendDays,
  getMoodTrendDays,
  getStressTrendDays,
  getWeekday,
  type DailyMedicationSummary,
  type DailyMigraineSummary,
  type DailyMoodSummary,
  type DailyStressSummary,
  type DateKey,
  type DaySummary,
  type MigraineState,
  type MoodState,
  type StressState,
  type TrackerState,
} from '../domain/habits';
import styles from './VisualSummary.module.css';

const EMPTY_MOOD_STATE: MoodState = createEmptyMoodState();
const EMPTY_MIGRAINE_STATE: MigraineState = createEmptyMigraineState();
const EMPTY_STRESS_STATE: StressState = createEmptyStressState();

interface VisualSummaryProps {
  state: TrackerState;
  moodState?: MoodState;
  migraineState?: MigraineState;
  stressState?: StressState;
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

export function VisualSummary({
  state,
  moodState = EMPTY_MOOD_STATE,
  migraineState = EMPTY_MIGRAINE_STATE,
  stressState = EMPTY_STRESS_STATE,
  date,
  today,
  onSelectDate,
}: VisualSummaryProps) {
  const summaryId = useId();
  const filterId = `${summaryId}-heatmap-filter`;
  const [filter, setFilter] = useState(ALL_FILTER);
  const [hovered, setHovered] = useState<DaySummary | null>(null);
  const [hoveredMood, setHoveredMood] = useState<DailyMoodSummary | null>(null);
  const [hoveredWorkStress, setHoveredWorkStress] = useState<DailyStressSummary | null>(null);
  const [hoveredHomeStress, setHoveredHomeStress] = useState<DailyStressSummary | null>(null);
  const [hoveredMigraine, setHoveredMigraine] = useState<DailyMigraineSummary | null>(null);
  const [hoveredMedication, setHoveredMedication] = useState<DailyMedicationSummary | null>(null);

  const handleRovingKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    let delta = 0;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') delta = 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') delta = -1;
    else if (e.key !== 'Home' && e.key !== 'End') return;

    const container = e.currentTarget.closest('[role="grid"], [role="group"]');
    if (!container) return;
    const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
    const currentIdx = buttons.indexOf(e.currentTarget);
    if (currentIdx === -1) return;

    const nextIdx =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? buttons.length - 1
          : Math.max(0, Math.min(buttons.length - 1, currentIdx + delta));
    if (nextIdx !== currentIdx) {
      e.preventDefault();
      buttons[nextIdx].focus();
    }
  };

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

  const moodTrendDays = useMemo(
    () => getMoodTrendDays(moodState, today, MOOD_TREND_DAYS),
    [moodState, today]
  );
  const shownMood = hoveredMood ?? moodTrendDays.find((d) => d.date === date) ?? null;

  const workStressTrendDays = useMemo(
    () => getStressTrendDays(stressState, 'work', today, STRESS_TREND_DAYS),
    [stressState, today]
  );
  const shownWorkStress =
    hoveredWorkStress ?? workStressTrendDays.find((d) => d.date === date) ?? null;

  const homeStressTrendDays = useMemo(
    () => getStressTrendDays(stressState, 'home', today, STRESS_TREND_DAYS),
    [stressState, today]
  );
  const shownHomeStress =
    hoveredHomeStress ?? homeStressTrendDays.find((d) => d.date === date) ?? null;

  const migraineTrendDays = useMemo(
    () => getMigraineTrendDays(migraineState, today, MIGRAINE_TREND_DAYS),
    [migraineState, today]
  );
  const shownMigraine = hoveredMigraine ?? migraineTrendDays.find((d) => d.date === date) ?? null;

  const medicationTrendDays = useMemo(
    () => getMedicationTrendDays(migraineState, today, MIGRAINE_TREND_DAYS),
    [migraineState, today]
  );
  const shownMedication =
    hoveredMedication ?? medicationTrendDays.find((d) => d.date === date) ?? null;

  return (
    <section className={styles.summary} aria-label="Visual summary">
      <div className={styles.habitTrendsRow}>
        <ProgressRing completed={day.completed} target={day.target} />

        <div className={styles.heatmapBlock}>
          <div className={styles.heatmapHeader}>
            <h2 className={styles.heading}>Last 12 weeks</h2>
            <label className={styles.filter} htmlFor={filterId}>
              <span className="sr-only">Heatmap filter</span>
              <select
                id={filterId}
                name="heatmap-filter"
                value={activeFilter}
                onChange={(e) => setFilter(e.target.value)}
              >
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
                      tabIndex={
                        d.date === date || (!days.some((x) => x.date === date) && d.date === today)
                          ? 0
                          : -1
                      }
                      title={describeSummary(d)}
                      onClick={() => onSelectDate(d.date)}
                      onKeyDown={handleRovingKeyDown}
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

          <p className={styles.tooltip} role="status">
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
      </div>

      <div className={styles.moodTrendBlock}>
        <div className={styles.moodTrendHeader}>
          <h2 className={styles.heading}>Last 30 days mood</h2>
          <p className={styles.moodTooltip} data-testid="mood-trend-tooltip">
            {shownMood ? describeMoodDay(shownMood) : '\u00a0'}
          </p>
        </div>

        <div className={styles.moodTrendStrip} role="group" aria-label="30-day daily average mood">
          {moodTrendDays.map((d) => {
            const heightPct =
              d.average === null ? 15 : Math.max(20, Math.round((d.average / 10) * 100));
            return (
              <button
                key={d.date}
                type="button"
                className={styles.moodDayBtn}
                data-mood-date={d.date}
                data-mood-level={d.level}
                aria-label={describeMoodDay(d)}
                aria-pressed={d.date === date}
                tabIndex={
                  d.date === date ||
                  (!moodTrendDays.some((x) => x.date === date) && d.date === today)
                    ? 0
                    : -1
                }
                title={describeMoodDay(d)}
                onClick={() => onSelectDate(d.date)}
                onKeyDown={handleRovingKeyDown}
                onMouseEnter={() => setHoveredMood(d)}
                onMouseLeave={() => setHoveredMood(null)}
                onFocus={() => setHoveredMood(d)}
                onBlur={() => setHoveredMood(null)}
              >
                <span
                  className={styles.moodBar}
                  data-mood-level={d.level}
                  style={{ height: `${heightPct}%` }}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </div>

      <div className={styles.moodTrendBlock}>
        <div className={styles.moodTrendHeader}>
          <h2 className={styles.heading}>Last 30 days work stress</h2>
          <p className={styles.moodTooltip} data-testid="work-stress-trend-tooltip">
            {shownWorkStress ? describeStressDay(shownWorkStress) : '\u00a0'}
          </p>
        </div>

        <div
          className={styles.moodTrendStrip}
          role="group"
          aria-label="30-day daily average work stress"
        >
          {workStressTrendDays.map((d) => {
            const heightPct =
              d.average === null ? 15 : Math.max(20, Math.round((d.average / 10) * 100));
            return (
              <button
                key={d.date}
                type="button"
                className={styles.moodDayBtn}
                data-work-stress-date={d.date}
                data-work-stress-level={d.level}
                aria-label={describeStressDay(d)}
                aria-pressed={d.date === date}
                tabIndex={
                  d.date === date ||
                  (!workStressTrendDays.some((x) => x.date === date) && d.date === today)
                    ? 0
                    : -1
                }
                title={describeStressDay(d)}
                onClick={() => onSelectDate(d.date)}
                onKeyDown={handleRovingKeyDown}
                onMouseEnter={() => setHoveredWorkStress(d)}
                onMouseLeave={() => setHoveredWorkStress(null)}
                onFocus={() => setHoveredWorkStress(d)}
                onBlur={() => setHoveredWorkStress(null)}
              >
                <span
                  className={styles.stressBar}
                  data-stress-level={d.level}
                  style={{ height: `${heightPct}%` }}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </div>

      <div className={styles.moodTrendBlock}>
        <div className={styles.moodTrendHeader}>
          <h2 className={styles.heading}>Last 30 days home stress</h2>
          <p className={styles.moodTooltip} data-testid="home-stress-trend-tooltip">
            {shownHomeStress ? describeStressDay(shownHomeStress) : '\u00a0'}
          </p>
        </div>

        <div
          className={styles.moodTrendStrip}
          role="group"
          aria-label="30-day daily average home stress"
        >
          {homeStressTrendDays.map((d) => {
            const heightPct =
              d.average === null ? 15 : Math.max(20, Math.round((d.average / 10) * 100));
            return (
              <button
                key={d.date}
                type="button"
                className={styles.moodDayBtn}
                data-home-stress-date={d.date}
                data-home-stress-level={d.level}
                aria-label={describeStressDay(d)}
                aria-pressed={d.date === date}
                tabIndex={
                  d.date === date ||
                  (!homeStressTrendDays.some((x) => x.date === date) && d.date === today)
                    ? 0
                    : -1
                }
                title={describeStressDay(d)}
                onClick={() => onSelectDate(d.date)}
                onKeyDown={handleRovingKeyDown}
                onMouseEnter={() => setHoveredHomeStress(d)}
                onMouseLeave={() => setHoveredHomeStress(null)}
                onFocus={() => setHoveredHomeStress(d)}
                onBlur={() => setHoveredHomeStress(null)}
              >
                <span
                  className={styles.stressBar}
                  data-stress-level={d.level}
                  style={{ height: `${heightPct}%` }}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </div>

      <div className={styles.moodTrendBlock}>
        <div className={styles.moodTrendHeader}>
          <h2 className={styles.heading}>Last 30 days migraines &amp; intensity</h2>
          <p className={styles.moodTooltip} data-testid="migraine-trend-tooltip">
            {shownMigraine ? describeMigraineDay(shownMigraine) : '\u00a0'}
          </p>
        </div>

        <div
          className={styles.moodTrendStrip}
          role="group"
          aria-label="30-day migraines and intensity"
        >
          {migraineTrendDays.map((d) => {
            const heightPct =
              d.level === 'empty'
                ? 15
                : d.level === 'clear'
                  ? 22
                  : d.level === 'cusp'
                    ? 35
                    : Math.max(40, Math.round(30 + ((d.peakPain ?? 1) / 10) * 70));
            return (
              <button
                key={d.date}
                type="button"
                className={styles.moodDayBtn}
                data-migraine-date={d.date}
                data-migraine-level={d.level}
                aria-label={describeMigraineDay(d)}
                aria-pressed={d.date === date}
                tabIndex={
                  d.date === date ||
                  (!migraineTrendDays.some((x) => x.date === date) && d.date === today)
                    ? 0
                    : -1
                }
                title={describeMigraineDay(d)}
                onClick={() => onSelectDate(d.date)}
                onKeyDown={handleRovingKeyDown}
                onMouseEnter={() => setHoveredMigraine(d)}
                onMouseLeave={() => setHoveredMigraine(null)}
                onFocus={() => setHoveredMigraine(d)}
                onBlur={() => setHoveredMigraine(null)}
              >
                <span
                  className={styles.migraineBar}
                  data-migraine-level={d.level}
                  style={{ height: `${heightPct}%` }}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </div>

      <div className={styles.moodTrendBlock}>
        <div className={styles.moodTrendHeader}>
          <h2 className={styles.heading}>Last 30 days pain medications</h2>
          <p className={styles.moodTooltip} data-testid="medication-trend-tooltip">
            {shownMedication ? describeMedicationDay(shownMedication) : '\u00a0'}
          </p>
        </div>

        <div
          className={styles.moodTrendStrip}
          role="group"
          aria-label="30-day pain medications taken"
        >
          {medicationTrendDays.map((d) => {
            const heightPct =
              d.intakeCount === 0
                ? 15
                : d.sumatriptanMg > SUMATRIPTAN_DAILY_MAX_MG
                  ? 100
                  : d.sumatriptanMg > 0
                    ? Math.max(32, Math.round((d.sumatriptanMg / SUMATRIPTAN_DAILY_MAX_MG) * 85))
                    : Math.min(85, Math.max(32, d.totalTablets * 22));
            return (
              <button
                key={d.date}
                type="button"
                className={styles.moodDayBtn}
                data-medication-date={d.date}
                data-medication-level={d.level}
                aria-label={describeMedicationDay(d)}
                aria-pressed={d.date === date}
                tabIndex={
                  d.date === date ||
                  (!medicationTrendDays.some((x) => x.date === date) && d.date === today)
                    ? 0
                    : -1
                }
                title={describeMedicationDay(d)}
                onClick={() => onSelectDate(d.date)}
                onKeyDown={handleRovingKeyDown}
                onMouseEnter={() => setHoveredMedication(d)}
                onMouseLeave={() => setHoveredMedication(null)}
                onFocus={() => setHoveredMedication(d)}
                onBlur={() => setHoveredMedication(null)}
              >
                <span
                  className={styles.medicationBar}
                  data-medication-level={d.level}
                  style={{ height: `${heightPct}%` }}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
