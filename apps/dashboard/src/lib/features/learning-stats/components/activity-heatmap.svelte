<script lang="ts">
  import { officeBusinessDay } from '@cio/utils/functions/office-rewards';
  import { t } from '$lib/utils/functions/translations';

  import { buildHeatmapGrid, formatLearningDay, HEATMAP_LEVEL_COUNT } from '../utils/heatmap-utils';
  import type { LearningActivityDay } from '../utils/types';

  interface Props {
    days: LearningActivityDay[];
  }

  let { days }: Props = $props();

  const WEEKDAY_LABELS = [
    { row: 0, key: 'learning_stats.heatmap.weekday_mon' },
    { row: 2, key: 'learning_stats.heatmap.weekday_wed' },
    { row: 4, key: 'learning_stats.heatmap.weekday_fri' }
  ];
  const LEVELS = Array.from({ length: HEATMAP_LEVEL_COUNT }, (_, level) => level);

  const grid = $derived(buildHeatmapGrid(days, officeBusinessDay(new Date())));
  const totalActivities = $derived(days.reduce((sum, activity) => sum + activity.count, 0));
  const summary = $derived($t('learning_stats.heatmap.summary', { count: totalActivities, days: days.length }));

  function monthName(month: number) {
    return $t('learning_stats.heatmap.month_short', { month });
  }
</script>

<figure class="flex flex-col gap-3">
  <div class="overflow-x-auto pb-1">
    <div class="heatmap inline-grid" role="img" aria-label={summary}>
      <div class="heatmap-months" aria-hidden="true">
        {#each grid.monthLabels as label (label.weekIndex)}
          <span class="ui:text-muted-foreground text-[10px]" style:grid-column={label.weekIndex + 1}
            >{monthName(label.month)}</span
          >
        {/each}
      </div>
      <div class="heatmap-weekdays" aria-hidden="true">
        {#each WEEKDAY_LABELS as weekday (weekday.row)}
          <span class="ui:text-muted-foreground text-[10px] leading-none" style:grid-row={weekday.row + 1}
            >{$t(weekday.key)}</span
          >
        {/each}
      </div>
      <div class="heatmap-cells" aria-hidden="true">
        {#each grid.weeks as week, weekIndex (weekIndex)}
          {#each week as cell (cell.day)}
            {#if cell.isFuture}
              <span class="heatmap-cell" data-future="true"></span>
            {:else}
              <span
                class="heatmap-cell"
                data-level={cell.level}
                title={$t('learning_stats.heatmap.cell', {
                  date: formatLearningDay(cell.day),
                  count: cell.count
                })}
              ></span>
            {/if}
          {/each}
        {/each}
      </div>
    </div>
  </div>
  <figcaption class="ui:text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
    <span>{summary}</span>
    <span class="flex items-center gap-1" aria-hidden="true">
      {$t('learning_stats.heatmap.less')}
      {#each LEVELS as level (level)}<span class="heatmap-cell" data-level={level}></span>{/each}
      {$t('learning_stats.heatmap.more')}
    </span>
  </figcaption>
</figure>

<style>
  .heatmap {
    --cell: 11px;
    --gap: 3px;
    grid-template-columns: auto 1fr;
    grid-template-rows: auto 1fr;
    column-gap: 6px;
    row-gap: 4px;
  }
  .heatmap-months {
    grid-column: 2;
    display: grid;
    grid-auto-columns: var(--cell);
    grid-auto-flow: column;
    column-gap: var(--gap);
    white-space: nowrap;
  }
  .heatmap-weekdays {
    grid-column: 1;
    grid-row: 2;
    display: grid;
    grid-template-rows: repeat(7, var(--cell));
    row-gap: var(--gap);
    align-items: center;
  }
  .heatmap-cells {
    grid-column: 2;
    grid-row: 2;
    display: grid;
    grid-template-rows: repeat(7, var(--cell));
    grid-auto-columns: var(--cell);
    grid-auto-flow: column;
    gap: var(--gap);
  }
  .heatmap-cell {
    display: block;
    width: 11px;
    height: 11px;
    border-radius: 2px;
    background: var(--muted);
    outline: 1px solid color-mix(in oklab, var(--foreground) 6%, transparent);
    outline-offset: -1px;
  }
  .heatmap-cell[data-future='true'] {
    background: transparent;
    outline: none;
  }
  .heatmap-cell[data-level='1'] {
    background: color-mix(in oklab, var(--primary) 30%, var(--muted));
  }
  .heatmap-cell[data-level='2'] {
    background: color-mix(in oklab, var(--primary) 55%, var(--muted));
  }
  .heatmap-cell[data-level='3'] {
    background: color-mix(in oklab, var(--primary) 78%, var(--muted));
  }
  .heatmap-cell[data-level='4'] {
    background: var(--primary);
  }
</style>
