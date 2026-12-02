import { shiftLearningDay } from '@cio/utils/functions/learning-leaderboard';

import type { HeatmapCell, HeatmapGrid, HeatmapMonthLabel, LearningActivityDay, LearningWeekDay } from './types';

export const HEATMAP_WEEK_COUNT = 52;
export const HEATMAP_LEVEL_COUNT = 5;

const DAYS_PER_WEEK = 7;
const MIN_WEEKS_BETWEEN_MONTH_LABELS = 3;

/** The intensity 0 to 4 of a day: 0 without activity, otherwise its share of the busiest day in four steps. */
export function heatmapLevel(count: number, maxCount: number): number {
  if (count <= 0 || maxCount <= 0) return 0;

  const topLevel = HEATMAP_LEVEL_COUNT - 1;

  return Math.min(topLevel, Math.max(1, Math.ceil((count / maxCount) * topLevel)));
}

function weekdayFromMonday(day: string): number {
  return (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % DAYS_PER_WEEK;
}

function monthLabelsOf(weeks: HeatmapCell[][]): HeatmapMonthLabel[] {
  const labels: HeatmapMonthLabel[] = [];
  weeks.forEach((week, weekIndex) => {
    const month = Number(week[0].day.slice(5, 7));
    const previousMonth = weekIndex > 0 ? Number(weeks[weekIndex - 1][0].day.slice(5, 7)) : null;
    if (month !== previousMonth) labels.push({ weekIndex, month });
  });

  const isFirstCrowded =
    labels.length > 1 && labels[1].weekIndex - labels[0].weekIndex < MIN_WEEKS_BETWEEN_MONTH_LABELS;
  const isLastCrowded =
    labels.length > 1 && weeks.length - labels[labels.length - 1].weekIndex < MIN_WEEKS_BETWEEN_MONTH_LABELS;
  const start = isFirstCrowded ? 1 : 0;
  const end = isLastCrowded ? labels.length - 1 : labels.length;

  return labels.slice(start, end);
}

/**
 * Lays out `weekCount` weeks ending with the week of `today` as columns of Monday-to-Sunday cells, each with its
 * activity count and intensity level, plus where each month starts. Days after `today` are marked as future.
 */
export function buildHeatmapGrid(
  days: LearningActivityDay[],
  today: string,
  weekCount: number = HEATMAP_WEEK_COUNT
): HeatmapGrid {
  const countByDay = new Map(days.map((activity) => [activity.day, activity.count]));
  const maxCount = Math.max(0, ...days.map((activity) => activity.count));
  const firstDay = shiftLearningDay(today, -weekdayFromMonday(today) - (weekCount - 1) * DAYS_PER_WEEK);
  const weeks = Array.from({ length: weekCount }, (_, weekIndex) =>
    Array.from({ length: DAYS_PER_WEEK }, (_, weekday): HeatmapCell => {
      const day = shiftLearningDay(firstDay, weekIndex * DAYS_PER_WEEK + weekday);
      const isFuture = day > today;
      const count = isFuture ? 0 : (countByDay.get(day) ?? 0);

      return { day, count, level: heatmapLevel(count, maxCount), isFuture };
    })
  );

  return { weeks, monthLabels: monthLabelsOf(weeks) };
}

/** Monday to Sunday of the week holding `today`, each with its activity count. */
export function buildLearningWeek(days: LearningActivityDay[], today: string): LearningWeekDay[] {
  const countByDay = new Map(days.map((activity) => [activity.day, activity.count]));
  const monday = shiftLearningDay(today, -weekdayFromMonday(today));

  return Array.from({ length: DAYS_PER_WEEK }, (_, weekday) => {
    const day = shiftLearningDay(monday, weekday);

    return { day, weekday, count: countByDay.get(day) ?? 0, isToday: day === today, isFuture: day > today };
  });
}

/** `YYYY-MM-DD` as `dd/mm/yyyy`. */
export function formatLearningDay(day: string): string {
  const [year, month, date] = day.split('-');

  return `${date}/${month}/${year}`;
}
