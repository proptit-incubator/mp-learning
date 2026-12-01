import { describe, expect, it } from 'vitest';

import { buildHeatmapGrid, formatLearningDay, heatmapLevel } from './heatmap-utils';

describe('heatmapLevel', () => {
  it('keeps empty days at 0 and spreads active days over 1 to 4', () => {
    expect(heatmapLevel(0, 10)).toBe(0);
    expect(heatmapLevel(1, 10)).toBe(1);
    expect(heatmapLevel(5, 10)).toBe(2);
    expect(heatmapLevel(10, 10)).toBe(4);
    expect(heatmapLevel(3, 0)).toBe(0);
  });
});

describe('buildHeatmapGrid', () => {
  it('ends with the week of today, Monday first, and marks days after today as future', () => {
    const grid = buildHeatmapGrid([{ day: '2026-12-01', count: 3 }], '2026-12-01');
    const lastWeek = grid.weeks.at(-1)!;

    expect(grid.weeks).toHaveLength(52);
    expect(grid.weeks.every((week) => week.length === 7)).toBe(true);
    expect(lastWeek[0].day).toBe('2026-11-30');
    expect(lastWeek[1]).toEqual({ day: '2026-12-01', count: 3, level: 4, isFuture: false });
    expect(lastWeek[2].isFuture).toBe(true);
    expect(grid.weeks[0][0].day).toBe('2025-12-08');
  });

  it('places activity on its day and labels each month from its first Monday and drops a crowded first label', () => {
    const grid = buildHeatmapGrid(
      [
        { day: '2026-11-02', count: 1 },
        { day: '2026-11-04', count: 4 }
      ],
      '2026-12-01',
      6
    );
    const cells = grid.weeks.flat();

    expect(cells.find((cell) => cell.day === '2026-11-02')?.level).toBe(1);
    expect(cells.find((cell) => cell.day === '2026-11-04')?.level).toBe(4);
    expect(grid.monthLabels).toEqual([{ weekIndex: 1, month: 11 }]);
  });
});

describe('formatLearningDay', () => {
  it('formats as dd/mm/yyyy', () => {
    expect(formatLearningDay('2026-03-07')).toBe('07/03/2026');
  });
});
