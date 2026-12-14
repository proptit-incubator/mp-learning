<script lang="ts">
  import * as Table from '@cio/ui/base/table';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { Progress } from '@cio/ui/base/progress';
  import { Empty } from '@cio/ui/custom/empty';
  import { Search } from '@cio/ui/custom/search';
  import { cn } from '@cio/ui/tools';
  import ArrowUpRightIcon from '@lucide/svelte/icons/arrow-up-right';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import BookCheckIcon from '@lucide/svelte/icons/book-check';
  import ShieldAlertIcon from '@lucide/svelte/icons/shield-alert';
  import TrendingDownIcon from '@lucide/svelte/icons/trending-down';
  import UsersRoundIcon from '@lucide/svelte/icons/users-round';

  import { t } from '$lib/utils/functions/translations';
  import { courseCompletionRate, filterLearningReportCourses, rateTone } from '../utils/learning-analytics-utils';
  import type { LearningCourseFilter, LearningReport } from '../utils/types';
  import StatTile from './stat-tile.svelte';

  interface Props {
    report: LearningReport;
    coursesPath: string | null;
  }

  let { report, coursesPath }: Props = $props();

  const courseFilters = ['all', 'assigned', 'overdue'] as const;
  let search = $state('');
  let courseFilter = $state<LearningCourseFilter>('all');

  const snapshot = $derived(report.snapshot);
  const filteredCourses = $derived(filterLearningReportCourses(snapshot.courses, search, courseFilter));
  const assignedCourses = $derived(snapshot.courses.filter((course) => course.assigned > 0));
  const coursesWithOverdue = $derived(snapshot.courses.filter((course) => course.overdue > 0).length);
  const lowCompletion = $derived(
    assignedCourses.filter((course) => {
      const rate = courseCompletionRate(course);

      return rate !== null && rate < 40;
    }).length
  );
</script>

<div class="space-y-4">
  <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
    <StatTile
      icon={BookOpenIcon}
      label={$t('learning_analytics.views.courses_total')}
      value={snapshot.courses.length}
      note={$t('learning_analytics.views.courses_assigned', { count: assignedCourses.length })}
    />
    <StatTile
      icon={UsersRoundIcon}
      label={$t('learning_analytics.enrolled_employees')}
      value={snapshot.enrolledEmployees}
      note={$t('learning_analytics.employee_coverage', { count: snapshot.employees })}
    />
    <StatTile
      icon={BookCheckIcon}
      tone="success"
      label={$t('learning_analytics.completion_rate')}
      value={report.completionRate === null ? '—' : `${report.completionRate}%`}
      note={$t('learning_analytics.assignment_completion', {
        completed: snapshot.completed,
        total: snapshot.assignments
      })}
    />
    <StatTile
      icon={ShieldAlertIcon}
      tone={coursesWithOverdue ? 'danger' : 'muted'}
      label={$t('learning_analytics.views.courses_overdue')}
      value={coursesWithOverdue}
      note={$t('learning_analytics.views.courses_low', { count: lowCompletion })}
      onclick={coursesWithOverdue ? () => (courseFilter = 'overdue') : undefined}
    />
  </div>

  <section id="learning-course-report" class="ui:bg-card ui:shadow-card scroll-mt-20 overflow-hidden rounded-xl border">
    <div class="flex flex-wrap items-start justify-between gap-4 p-5">
      <div class="space-y-1">
        <h2 class="text-sm font-semibold">{$t('learning_analytics.courses_title')}</h2>
        <p class="ui:text-muted-foreground text-xs leading-relaxed">{$t('learning_analytics.courses_note')}</p>
      </div>
      <Search placeholder={$t('courses.search_placeholder')} bind:value={search} />
    </div>
    <div class="flex flex-wrap items-center gap-2 px-5 pb-4">
      {#each courseFilters as filter (filter)}<Button
          size="xs"
          variant={courseFilter === filter ? 'default' : 'outline'}
          aria-pressed={courseFilter === filter}
          onclick={() => (courseFilter = filter)}>{$t(`learning_analytics.filters.${filter}`)}</Button
        >{/each}
      <span class="ui:text-muted-foreground ml-auto flex items-center gap-3 text-[11px]">
        <span class="inline-flex items-center gap-1"><span class="size-2 rounded-full bg-rose-500"></span>&lt; 40%</span
        >
        <span class="inline-flex items-center gap-1"><span class="size-2 rounded-full bg-amber-500"></span>40–69%</span>
        <span class="inline-flex items-center gap-1"><span class="size-2 rounded-full bg-emerald-500"></span>≥ 70%</span
        >
      </span>
    </div>
    {#if !snapshot.courses.length}
      <Empty
        icon={BookOpenIcon}
        title={$t('learning_analytics.no_courses')}
        description={$t('learning_analytics.no_courses_description')}
        class="md:p-6!"
        >{#if coursesPath}<Button variant="outline" size="sm" href={coursesPath}
            >{$t('learning_analytics.manage_courses')}</Button
          >{/if}</Empty
      >
    {:else if !filteredCourses.length}
      <Empty
        icon={BookOpenIcon}
        title={$t('mp_workspace.no_results')}
        description={$t('mp_workspace.adjust_search')}
        class="md:p-6!"
      />
    {:else}
      <div class="overflow-x-auto">
        <Table.Root class="min-w-[980px] table-fixed [&_th]:leading-snug [&_th]:whitespace-normal">
          <Table.Header>
            <Table.Row>
              <Table.Head class="w-[28%]">{$t('learning_analytics.course')}</Table.Head>
              <Table.Head class="text-right">{$t('learning_analytics.filters.assigned')}</Table.Head>
              <Table.Head class="text-right">{$t('learning_analytics.not_started')}</Table.Head>
              <Table.Head class="text-right">{$t('learning_analytics.in_progress')}</Table.Head>
              <Table.Head class="text-right">{$t('learning_analytics.completed')}</Table.Head>
              <Table.Head class="text-right">{$t('learning_analytics.filters.overdue')}</Table.Head>
              <Table.Head class="text-right">{$t('learning_analytics.completion_rate')}</Table.Head>
              <Table.Head class="w-[16%]">{$t('learning_analytics.content_progress')}</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each filteredCourses as course (course.id)}
              {@const rate = courseCompletionRate(course)}
              <Table.Row class={cn(course.overdue > 0 && 'bg-rose-50/60 dark:bg-rose-500/5')}>
                <Table.Cell>
                  {#if coursesPath}<a
                      href={`/courses/${course.id}/people`}
                      class="ui:hover:text-primary flex w-full min-w-0 items-start gap-2 font-medium"
                      ><span class="line-clamp-2 min-w-0">{course.title}</span><ArrowUpRightIcon
                        class="ui:text-muted-foreground mt-0.5 size-3 shrink-0"
                      /></a
                    >{:else}<span class="line-clamp-2 min-w-0 font-medium">{course.title}</span>{/if}
                  <div class="mt-1 flex flex-wrap gap-1">
                    {#if !course.isPublished}<Badge variant="outline">{$t('learning_analytics.draft')}</Badge
                      >{:else if course.assigned === 0}<span class="ui:text-muted-foreground text-[11px]"
                        >{$t('learning_analytics.course_unassigned')}</span
                      >{/if}
                    {#if rate !== null && rate < 40 && course.assigned >= 3}
                      <Badge variant="destructive" class="text-[10px]"
                        ><TrendingDownIcon />{$t('learning_analytics.views.low_completion')}</Badge
                      >
                    {/if}
                  </div>
                </Table.Cell>
                <Table.Cell class="text-right tabular-nums">{course.assigned}</Table.Cell>
                <Table.Cell class="ui:text-muted-foreground text-right tabular-nums">{course.not_started}</Table.Cell>
                <Table.Cell class="text-right tabular-nums">{course.in_progress}</Table.Cell>
                <Table.Cell class="text-right tabular-nums">{course.completed}</Table.Cell>
                <Table.Cell class="text-right tabular-nums"
                  >{#if course.overdue}<Badge variant="destructive">{course.overdue}</Badge>{:else}<span
                      class="ui:text-muted-foreground">0</span
                    >{/if}</Table.Cell
                >
                <Table.Cell class={cn('text-right font-semibold tabular-nums', rateTone(rate))}
                  >{rate === null ? '—' : `${rate}%`}</Table.Cell
                >
                <Table.Cell
                  >{#if course.progress === null}<span class="ui:text-muted-foreground">—</span>{:else}<div
                      class="flex items-center gap-3"
                    >
                      <Progress value={course.progress} class="h-1.5 min-w-16 flex-1" /><span
                        class="w-9 text-right text-xs tabular-nums">{course.progress}%</span
                      >
                    </div>{/if}</Table.Cell
                >
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
      </div>
    {/if}
    <div class="ui:border-border ui:text-muted-foreground border-t px-5 py-3 text-[11px]">
      {$t('learning_analytics.progress_definition')}
    </div>
  </section>
</div>
