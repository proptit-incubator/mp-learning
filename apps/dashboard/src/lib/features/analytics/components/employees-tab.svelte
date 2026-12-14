<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import * as Select from '@cio/ui/base/select';
  import * as Table from '@cio/ui/base/table';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { Progress } from '@cio/ui/base/progress';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import { Search } from '@cio/ui/custom/search';
  import { UserAvatar } from '@cio/ui/custom/user-avatar';
  import { cn } from '@cio/ui/tools';
  import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
  import ArrowUpRightIcon from '@lucide/svelte/icons/arrow-up-right';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
  import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
  import RouteIcon from '@lucide/svelte/icons/route';

  import { EnrollmentStateBadge } from '$features/enrollment';
  import ExportMenu from '$features/ui/export/export-menu.svelte';
  import SectionCard from '$features/ui/section-card.svelte';
  import { getIntlLocale } from '$lib/utils/functions/intl-locale';
  import { t } from '$lib/utils/functions/translations';
  import { LearningAssignmentsApi } from '../api/learning-analytics.svelte';
  import { buildAssignmentExport } from '../utils/learning-analytics-utils';
  import type { LearningReport, LearningState, PathAnalytics } from '../utils/types';

  interface Props {
    report: LearningReport;
    pathData: PathAnalytics | null;
    departmentId: string;
    rowState: LearningState | 'all';
    employeesPath: string;
    coursesPath: string | null;
    pathsPath: string | null;
  }

  let {
    report,
    pathData,
    departmentId,
    rowState = $bindable(),
    employeesPath,
    coursesPath,
    pathsPath
  }: Props = $props();

  const STATE_OPTIONS = ['overdue', 'expired', 'not_started', 'in_progress', 'completed', 'waived'] as const;
  const assignmentsApi = new LearningAssignmentsApi();
  let rowCourseId = $state('');
  let rowBatch = $state('');
  let rowSearch = $state('');
  let searchTimer: ReturnType<typeof setTimeout> | undefined;

  const snapshot = $derived(report.snapshot);
  const assignmentFilters = $derived({
    departmentId,
    courseId: rowCourseId,
    batchLabel: rowBatch,
    state: rowState,
    search: rowSearch
  });
  const assignmentPages = $derived(Math.max(1, Math.ceil(assignmentsApi.total / assignmentsApi.limit)));
  const pathAttention = $derived(pathData?.attention ?? []);

  $effect(() => {
    const filters = assignmentFilters;
    if (!report.generatedAt) return;

    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => untrack(() => assignmentsApi.load(filters)), filters.search ? 300 : 0);
  });

  onDestroy(() => {
    assignmentsApi.cancel();
    clearTimeout(searchTimer);
  });

  function formatDay(value: string | null) {
    return value ? new Intl.DateTimeFormat(getIntlLocale(), { dateStyle: 'medium' }).format(new Date(value)) : '';
  }

  async function loadAssignmentExport() {
    const rows = await assignmentsApi.loadAll(assignmentFilters);

    return buildAssignmentExport(
      rows,
      $t('learning_analytics.assigned_section.title'),
      {
        employee: $t('employees.name'),
        code: $t('employees.code'),
        department: $t('employees.department'),
        course: $t('learning_analytics.course'),
        batch: $t('enrollment.batch'),
        due: $t('enrollment.due'),
        state: $t('enrollment.state_label'),
        progress: $t('enrollment.progress'),
        completed: $t('employees.completed'),
        validUntil: $t('enrollment.valid_until')
      },
      (state) => $t(`enrollment.state.${state}`)
    );
  }

  function pathDueLabel(row: (typeof pathAttention)[number]) {
    if (row.isOverdue && row.daysLeft !== null) {
      return $t('onboarding_paths.report.overdue_by', { days: Math.abs(row.daysLeft) });
    }
    if (row.isDueSoon && row.daysLeft !== null) {
      return row.daysLeft === 0
        ? $t('onboarding_paths.report.due_today')
        : $t('onboarding_paths.report.days_left', { days: row.daysLeft });
    }

    return $t('onboarding_paths.report.state.NOT_STARTED');
  }
</script>

<div class="space-y-4">
  <div class="grid items-start gap-4 xl:grid-cols-2">
    <SectionCard title={$t('learning_analytics.attention_title')} description={$t('learning_analytics.attention_note')}>
      {#snippet action()}<Button variant="ghost" size="sm" href={employeesPath} class="ui:text-primary"
          >{$t('learning_analytics.employee_directory')}<ArrowRightIcon class="size-3.5" /></Button
        >{/snippet}
      {#if snapshot.attention.length === 0}
        <p class="ui:text-muted-foreground py-6 text-center text-sm">{$t('learning_analytics.no_priorities')}</p>
      {:else}
        <ul class="ui:divide-border divide-y">
          {#each snapshot.attention as employee (employee.id)}
            <li>
              <a
                href={`${employeesPath}?profileId=${employee.id}`}
                class="ui:hover:bg-muted/50 flex flex-wrap items-center gap-3 rounded-lg py-3 transition-colors"
                ><UserAvatar src={employee.avatarUrl} alt={employee.fullname} class="size-8" /><span
                  class="min-w-0 flex-1 text-sm font-medium"
                  >{employee.fullname}
                  <span class="ui:text-muted-foreground block text-xs font-normal">{employee.department}</span></span
                >{#if employee.overdue}<Badge variant="destructive"
                    >{$t('learning_analytics.overdue_count', { count: employee.overdue })}</Badge
                  >{:else if employee.assigned === 0}<Badge variant="outline"
                    >{$t('learning_analytics.unassigned')}</Badge
                  >{:else}<Badge variant="secondary"
                    >{$t('learning_analytics.not_started_count', { count: employee.not_started })}</Badge
                  >{/if}<ArrowUpRightIcon class="ui:text-muted-foreground size-4" /></a
              >
            </li>
          {/each}
        </ul>
      {/if}
    </SectionCard>

    <SectionCard
      title={$t('learning_analytics.views.path_attention_title')}
      description={$t('learning_analytics.views.path_attention_note')}
    >
      {#if pathAttention.length === 0}
        <p class="ui:text-muted-foreground py-6 text-center text-sm">
          {$t('learning_analytics.views.path_all_on_track')}
        </p>
      {:else}
        <ul class="ui:divide-border max-h-96 divide-y overflow-y-auto">
          {#each pathAttention as row (`${row.pathId}:${row.employeeId}`)}
            <li class="flex flex-wrap items-center gap-3 py-2.5">
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-medium">{row.fullname}</span>
                <span class="ui:text-muted-foreground flex items-center gap-1 truncate text-xs">
                  <RouteIcon size={12} class="custom shrink-0" />
                  {#if pathsPath}
                    <a href={`${pathsPath}/${row.pathId}?tab=report`} class="ui:hover:text-primary truncate"
                      >{row.pathTitle}</a
                    >
                  {:else}<span class="truncate">{row.pathTitle}</span>{/if}
                  {row.department ? `· ${row.department}` : ''}
                </span>
              </span>
              <span class="w-14 text-right text-xs tabular-nums">{row.percent}%</span>
              <Badge variant={row.isOverdue ? 'destructive' : row.isDueSoon ? 'warning' : 'secondary'}>
                {pathDueLabel(row)}
              </Badge>
            </li>
          {/each}
        </ul>
      {/if}
    </SectionCard>
  </div>

  <section
    id="learning-assigned-report"
    class="ui:bg-card ui:shadow-card scroll-mt-20 overflow-hidden rounded-xl border"
  >
    <div class="flex flex-wrap items-start justify-between gap-4 p-5">
      <div class="space-y-1">
        <h2 class="text-sm font-semibold">{$t('learning_analytics.assigned_section.title')}</h2>
        <p class="ui:text-muted-foreground text-xs leading-relaxed">{$t('learning_analytics.assigned_section.note')}</p>
      </div>
      <ExportMenu
        document={loadAssignmentExport}
        estimatedRowCount={assignmentsApi.total}
        disabled={!assignmentsApi.total}
        testId="learning-assignments-export"
      />
    </div>
    <div class="flex flex-wrap gap-2 px-5">
      {#each STATE_OPTIONS as state (state)}
        <button
          type="button"
          class={cn(
            'ui:bg-muted ui:hover:bg-accent rounded-lg px-3 py-2 text-left text-xs',
            rowState === state && 'ring-primary ring-2',
            state === 'overdue' && snapshot.overdue > 0 && 'ui:bg-danger-soft ui:text-danger-foreground'
          )}
          aria-pressed={rowState === state}
          onclick={() => (rowState = rowState === state ? 'all' : state)}
          ><span class="block text-lg font-semibold tabular-nums">{snapshot[state]}</span>{$t(
            `enrollment.state.${state}`
          )}</button
        >
      {/each}
    </div>
    <div class="flex flex-wrap items-center gap-2 p-5">
      <Search placeholder={$t('employees.search')} bind:value={rowSearch} />
      <Select.Root type="single" value={rowCourseId} onValueChange={(value) => (rowCourseId = value ?? '')}>
        <Select.Trigger class="w-56"
          >{snapshot.courses.find((course) => course.id === rowCourseId)?.title ??
            $t('learning_analytics.assigned_section.all_courses')}</Select.Trigger
        >
        <Select.Content>
          <Select.Item value="">{$t('learning_analytics.assigned_section.all_courses')}</Select.Item>
          {#each snapshot.courses.filter((course) => course.assigned > 0) as course (course.id)}
            <Select.Item value={course.id}>{course.title}</Select.Item>
          {/each}
        </Select.Content>
      </Select.Root>
      <Select.Root type="single" value={rowBatch} onValueChange={(value) => (rowBatch = value ?? '')}>
        <Select.Trigger class="w-48">{rowBatch || $t('learning_analytics.assigned_section.all_batches')}</Select.Trigger
        >
        <Select.Content>
          <Select.Item value="">{$t('learning_analytics.assigned_section.all_batches')}</Select.Item>
          {#each snapshot.batches as batch (batch.batchLabel)}
            <Select.Item value={batch.batchLabel}>{batch.batchLabel} · {batch.completed}/{batch.assigned}</Select.Item>
          {/each}
        </Select.Content>
      </Select.Root>
      {#if rowState !== 'all'}
        <Button variant="ghost" size="sm" onclick={() => (rowState = 'all')}>{$t('enrollment.clear')}</Button>
      {/if}
    </div>
    {#if assignmentsApi.loading && !assignmentsApi.rows.length}
      <div class="space-y-2 p-5">
        {#each [0, 1, 2] as index (index)}<Skeleton class="h-10 w-full" />{/each}
      </div>
    {:else if !assignmentsApi.rows.length}
      <Empty
        icon={BookOpenIcon}
        title={$t('learning_analytics.assigned_section.empty')}
        description={$t('mp_workspace.adjust_search')}
        class="md:p-6!"
      />
    {:else}
      <div class="overflow-x-auto">
        <Table.Root class="min-w-[900px]">
          <Table.Header>
            <Table.Row>
              <Table.Head>{$t('employees.name')}</Table.Head>
              <Table.Head>{$t('learning_analytics.course')}</Table.Head>
              <Table.Head>{$t('enrollment.batch')}</Table.Head>
              <Table.Head>{$t('enrollment.due')}</Table.Head>
              <Table.Head>{$t('enrollment.state_label')}</Table.Head>
              <Table.Head>{$t('enrollment.progress')}</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each assignmentsApi.rows as row (row.enrollmentId)}
              <Table.Row class={cn(row.state === 'overdue' && 'bg-rose-50/60 dark:bg-rose-500/5')}>
                <Table.Cell
                  ><a
                    href={`${employeesPath}?search=${encodeURIComponent(row.employeeCode)}`}
                    class="ui:hover:text-primary font-medium">{row.fullname}</a
                  >
                  <p class="ui:text-muted-foreground text-xs">
                    {row.employeeCode}{row.department ? ` · ${row.department}` : ''}
                  </p></Table.Cell
                >
                <Table.Cell
                  >{#if coursesPath}<a href={`/courses/${row.courseId}/people`} class="ui:hover:text-primary"
                      >{row.courseTitle}</a
                    >{:else}{row.courseTitle}{/if}</Table.Cell
                >
                <Table.Cell>{row.batchLabel ?? ''}</Table.Cell>
                <Table.Cell>{formatDay(row.dueDate)}</Table.Cell>
                <Table.Cell><EnrollmentStateBadge state={row.state} /></Table.Cell>
                <Table.Cell
                  ><div class="flex items-center gap-2">
                    <Progress value={row.progress} class="h-1.5 w-20" /><span class="text-xs tabular-nums"
                      >{row.progress}%</span
                    >
                  </div></Table.Cell
                >
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3 text-xs">
        <p class="ui:text-muted-foreground">
          {$t('learning_analytics.assigned_section.total', { count: assignmentsApi.total })}
        </p>
        <div class="flex items-center gap-3">
          <span>{$t('employees.page_label', { page: assignmentsApi.page, pages: assignmentPages })}</span><Button
            size="icon"
            variant="secondary"
            aria-label={$t('employees.previous')}
            disabled={assignmentsApi.page <= 1 || assignmentsApi.loading}
            onclick={() => assignmentsApi.load(assignmentFilters, assignmentsApi.page - 1)}
            ><ChevronLeftIcon size={16} /></Button
          ><Button
            size="icon"
            variant="secondary"
            aria-label={$t('employees.next')}
            disabled={assignmentsApi.page >= assignmentPages || assignmentsApi.loading}
            onclick={() => assignmentsApi.load(assignmentFilters, assignmentsApi.page + 1)}
            ><ChevronRightIcon size={16} /></Button
          >
        </div>
      </div>
    {/if}
  </section>
</div>
