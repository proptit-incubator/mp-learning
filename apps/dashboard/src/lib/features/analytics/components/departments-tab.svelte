<script lang="ts">
  import * as Table from '@cio/ui/base/table';
  import { Badge } from '@cio/ui/base/badge';
  import { Empty } from '@cio/ui/custom/empty';
  import { cn } from '@cio/ui/tools';
  import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
  import Building2Icon from '@lucide/svelte/icons/building-2';
  import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';

  import { t } from '$lib/utils/functions/translations';
  import { departmentCompletionRate, rateCell, rateTone } from '../utils/learning-analytics-utils';
  import type { LearningReport, PathAnalytics } from '../utils/types';

  interface Props {
    report: LearningReport;
    pathData: PathAnalytics | null;
    selectedDepartmentId: string;
    onselect: (departmentId: string) => void;
  }

  let { report, pathData, selectedDepartmentId, onselect }: Props = $props();

  const rows = $derived.by(() => {
    const pathByKey = new Map((pathData?.departments ?? []).map((row) => [row.departmentId ?? 'none', row]));
    const keys = new Set([
      ...report.snapshot.departments.map((row) => row.departmentId ?? 'none'),
      ...pathByKey.keys()
    ]);

    return [...keys]
      .map((key) => {
        const course = report.snapshot.departments.find((row) => (row.departmentId ?? 'none') === key) ?? null;
        const path = pathByKey.get(key) ?? null;
        const name = course?.department ?? path?.department ?? '';
        const courseRate = course ? departmentCompletionRate(course) : null;

        return { key, name, course, path, courseRate, overdue: (course?.overdue ?? 0) + (path?.overdue ?? 0) };
      })
      .sort((left, right) => right.overdue - left.overdue || (left.courseRate ?? 101) - (right.courseRate ?? 101));
  });
  const heatmapPaths = $derived((pathData?.paths ?? []).filter((path) => path.members > 0));
  const heatmapRows = $derived(rows.filter((row) => row.path));
  const worstKey = $derived(rows.find((row) => row.overdue > 0)?.key ?? null);
</script>

<div class="space-y-4">
  {#if rows.length === 0}
    <Empty icon={Building2Icon} title={$t('learning_analytics.views.no_departments')} variant="page" />
  {:else}
    <section
      class="ui:bg-card ui:shadow-card overflow-hidden rounded-xl border"
      data-testid="learning-report-departments"
    >
      <div class="space-y-1 p-5">
        <h2 class="text-sm font-semibold">{$t('learning_analytics.departments.title')}</h2>
        <p class="ui:text-muted-foreground text-xs leading-relaxed">
          {$t('learning_analytics.views.departments_note')}
        </p>
      </div>
      <div class="overflow-x-auto">
        <Table.Root class="min-w-[960px] [&_th]:leading-snug [&_th]:whitespace-normal">
          <Table.Header>
            <Table.Row>
              <Table.Head rowspan={2} class="align-bottom">{$t('employees.department')}</Table.Head>
              <Table.Head rowspan={2} class="text-right align-bottom"
                >{$t('learning_analytics.departments.columns.employees')}</Table.Head
              >
              <Table.Head colspan={3} class="ui:bg-info-soft/50 text-center"
                >{$t('learning_analytics.views.group_courses')}</Table.Head
              >
              <Table.Head colspan={3} class="bg-violet-500/10 text-center"
                >{$t('learning_analytics.views.group_paths')}</Table.Head
              >
            </Table.Row>
            <Table.Row>
              <Table.Head class="ui:bg-info-soft/30 text-right"
                >{$t('learning_analytics.departments.columns.assignments')}</Table.Head
              >
              <Table.Head class="ui:bg-info-soft/30 text-right"
                >{$t('learning_analytics.departments.columns.completion')}</Table.Head
              >
              <Table.Head class="ui:bg-info-soft/30 text-right"
                >{$t('learning_analytics.departments.columns.overdue')}</Table.Head
              >
              <Table.Head class="bg-violet-500/5 text-right">{$t('onboarding_paths.report.kpi.members')}</Table.Head>
              <Table.Head class="bg-violet-500/5 text-right"
                >{$t('learning_analytics.departments.columns.completion')}</Table.Head
              >
              <Table.Head class="bg-violet-500/5 text-right"
                >{$t('learning_analytics.departments.columns.overdue')}</Table.Head
              >
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each rows as row (row.key)}
              <Table.Row
                class={cn(
                  'ui:hover:bg-muted/50 cursor-pointer',
                  row.key === selectedDepartmentId && 'ui:bg-primary/5',
                  row.key === worstKey && 'bg-rose-50/60 dark:bg-rose-500/5'
                )}
                onclick={() => onselect(row.key)}
              >
                <Table.Cell class="ui:whitespace-normal">
                  <button
                    type="button"
                    class="ui:hover:text-primary inline-flex items-center gap-1 text-left font-medium"
                    onclick={(event) => {
                      event.stopPropagation();
                      onselect(row.key);
                    }}
                    >{row.name || $t('learning_analytics.departments.none')}<ArrowRightIcon
                      class="ui:text-muted-foreground size-3.5"
                    /></button
                  >
                </Table.Cell>
                <Table.Cell class="text-right tabular-nums"
                  >{row.course?.employees ?? row.path?.learners ?? 0}</Table.Cell
                >
                <Table.Cell class="text-right tabular-nums">{row.course?.assigned ?? 0}</Table.Cell>
                <Table.Cell class={cn('text-right font-semibold tabular-nums', rateTone(row.courseRate))}
                  >{row.courseRate === null ? '—' : `${row.courseRate}%`}</Table.Cell
                >
                <Table.Cell class="text-right tabular-nums"
                  >{#if row.course?.overdue}<Badge variant="destructive">{row.course.overdue}</Badge
                    >{:else}0{/if}</Table.Cell
                >
                <Table.Cell class="text-right tabular-nums">{row.path?.members ?? 0}</Table.Cell>
                <Table.Cell
                  class={cn('text-right font-semibold tabular-nums', rateTone(row.path?.completionRate ?? null))}
                  >{row.path?.completionRate == null ? '—' : `${row.path.completionRate}%`}</Table.Cell
                >
                <Table.Cell class="text-right tabular-nums"
                  >{#if row.path?.overdue}<Badge variant="destructive">{row.path.overdue}</Badge
                    >{:else}0{/if}</Table.Cell
                >
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
      </div>
    </section>

    {#if heatmapPaths.length && heatmapRows.length}
      <section class="ui:bg-card ui:shadow-card overflow-hidden rounded-xl border">
        <div class="flex flex-wrap items-start justify-between gap-3 p-5">
          <div class="space-y-1">
            <h2 class="text-sm font-semibold">{$t('learning_analytics.views.heatmap_title')}</h2>
            <p class="ui:text-muted-foreground text-xs leading-relaxed">
              {$t('learning_analytics.views.heatmap_note')}
            </p>
          </div>
          <div class="flex items-center gap-1 text-[11px]">
            {#each [10, 40, 60, 90] as sample (sample)}
              <span class={cn('rounded px-1.5 py-0.5 tabular-nums', rateCell(sample))}
                >{sample < 25 ? '<25' : sample < 50 ? '25–49' : sample < 75 ? '50–74' : '≥75'}%</span
              >
            {/each}
          </div>
        </div>
        <div class="overflow-x-auto px-5 pb-5">
          <table class="w-full border-separate border-spacing-1 text-xs">
            <thead>
              <tr>
                <th class="ui:text-muted-foreground min-w-40 text-left font-medium">{$t('employees.department')}</th>
                {#each heatmapPaths as path (path.id)}
                  <th class="ui:text-muted-foreground max-w-36 min-w-24 align-bottom font-medium">
                    <span class="line-clamp-2" title={path.title}>{path.title}</span>
                  </th>
                {/each}
              </tr>
            </thead>
            <tbody>
              {#each heatmapRows as row (row.key)}
                <tr>
                  <td class="py-1 pr-2 font-medium">{row.name || $t('learning_analytics.departments.none')}</td>
                  {#each heatmapPaths as path (path.id)}
                    {@const cell = row.path?.paths.find((entry) => entry.pathId === path.id)}
                    <td
                      class={cn(
                        'h-10 rounded-md text-center font-semibold tabular-nums',
                        cell ? rateCell(cell.averagePercent) : 'ui:bg-muted/40 ui:text-muted-foreground'
                      )}
                      title={cell
                        ? $t('learning_analytics.views.heatmap_cell', {
                            members: cell.members,
                            completed: cell.completed,
                            overdue: cell.overdue
                          })
                        : ''}
                    >
                      {#if cell}
                        {cell.averagePercent ?? 0}%
                        {#if cell.overdue}<TriangleAlertIcon size={10} class="custom ml-0.5 inline" />{/if}
                      {:else}·{/if}
                    </td>
                  {/each}
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </section>
    {/if}
  {/if}
</div>
