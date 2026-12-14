<script lang="ts">
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { cn } from '@cio/ui/tools';
  import AlarmClockIcon from '@lucide/svelte/icons/alarm-clock';
  import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
  import ClockIcon from '@lucide/svelte/icons/clock-3';
  import RouteIcon from '@lucide/svelte/icons/route';
  import ShieldAlertIcon from '@lucide/svelte/icons/shield-alert';
  import UserPlusIcon from '@lucide/svelte/icons/user-plus';
  import type { Component } from 'svelte';

  import SectionCard from '$features/ui/section-card.svelte';
  import { t } from '$lib/utils/functions/translations';
  import { coursesNeedingAttention, rateTone } from '../utils/learning-analytics-utils';
  import type {
    AnalyticsRange,
    LearningAnalyticsTab,
    LearningReport,
    LearningState,
    PathAnalytics
  } from '../utils/types';
  import LearningActivityChart from './learning-activity-chart.svelte';
  import RangePicker from './range-picker.svelte';

  interface Props {
    report: LearningReport;
    pathData: PathAnalytics | null;
    pathLoading: boolean;
    range: AnalyticsRange;
    activityLoading: boolean;
    employeesPath: string;
    pathsPath: string | null;
    onrange: (days: AnalyticsRange) => void;
    onnavigate: (tab: LearningAnalyticsTab, state?: LearningState) => void;
  }

  let { report, pathData, pathLoading, range, activityLoading, employeesPath, pathsPath, onrange, onnavigate }: Props =
    $props();

  type Alert = {
    key: string;
    icon: Component;
    count: number;
    tone: 'danger' | 'warning' | 'info';
    action: { tab: LearningAnalyticsTab; state?: LearningState } | { href: string };
  };

  const snapshot = $derived(report.snapshot);
  const pathTotals = $derived(pathData?.totals);
  const alerts = $derived.by(() => {
    const list: Alert[] = [
      {
        key: 'course_overdue',
        icon: ShieldAlertIcon,
        count: snapshot.overdue,
        tone: 'danger',
        action: { tab: 'employees', state: 'overdue' }
      },
      {
        key: 'path_overdue',
        icon: RouteIcon,
        count: pathTotals?.overdue ?? 0,
        tone: 'danger',
        action: { tab: 'paths' }
      },
      {
        key: 'path_due_soon',
        icon: AlarmClockIcon,
        count: pathTotals?.dueSoon ?? 0,
        tone: 'warning',
        action: { tab: 'paths' }
      },
      {
        key: 'not_started',
        icon: ClockIcon,
        count: snapshot.not_started,
        tone: 'info',
        action: { tab: 'employees', state: 'not_started' }
      },
      {
        key: 'unassigned',
        icon: UserPlusIcon,
        count: report.unassignedEmployees,
        tone: 'info',
        action: { href: `${employeesPath}?enrollment=not_enrolled` }
      }
    ];

    return list.filter((alert) => alert.count > 0);
  });
  const watchCourses = $derived(coursesNeedingAttention(snapshot.courses, 5));
  const watchPaths = $derived(
    [...(pathData?.paths ?? [])]
      .filter((path) => path.members > 0 && path.status === 'ACTIVE')
      .sort((left, right) => right.overdue - left.overdue || (left.completionRate ?? 0) - (right.completionRate ?? 0))
      .slice(0, 5)
  );
  const toneClass: Record<Alert['tone'], string> = {
    danger: 'ui:bg-danger-soft ui:text-danger-foreground border-rose-200 dark:border-rose-500/30',
    warning: 'ui:bg-warning-soft ui:text-warning-foreground border-amber-200 dark:border-amber-500/30',
    info: 'ui:bg-info-soft ui:text-info-foreground border-blue-200 dark:border-blue-500/30'
  };
  const states = $derived([
    { key: 'completed', count: snapshot.completed, color: 'ui:bg-success', label: 'learning_analytics.completed' },
    {
      key: 'in_progress',
      count: snapshot.in_progress,
      color: 'ui:bg-primary',
      label: 'learning_analytics.in_progress'
    },
    {
      key: 'not_started',
      count: snapshot.not_started,
      color: 'ui:bg-muted-foreground/30',
      label: 'learning_analytics.not_started'
    }
  ]);

  function runAlert(alert: Alert) {
    if ('tab' in alert.action) onnavigate(alert.action.tab, alert.action.state);
  }
</script>

{#snippet metric(label: string, value: string | number, emphasis: 'danger' | 'success' | null = null)}
  <div class="min-w-0">
    <p
      class={cn(
        'text-2xl leading-none font-semibold tabular-nums',
        emphasis === 'danger' && 'ui:text-danger-foreground',
        emphasis === 'success' && 'ui:text-success-foreground'
      )}
    >
      {value}
    </p>
    <p class="ui:text-muted-foreground mt-1.5 text-[11px] leading-snug">{label}</p>
  </div>
{/snippet}

<div class="space-y-4">
  <section aria-label={$t('learning_analytics.views.attention')} data-testid="learning-report-alerts">
    {#if alerts.length}
      <div class="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        {#each alerts as alert (alert.key)}
          {#if 'href' in alert.action}
            <a
              href={alert.action.href}
              class={cn(
                'flex items-center gap-3 rounded-xl border p-3 transition hover:brightness-95',
                toneClass[alert.tone]
              )}
            >
              <alert.icon class="custom size-5 shrink-0" />
              <span class="min-w-0 flex-1 text-xs leading-snug">
                <strong class="block text-xl leading-tight tabular-nums">{alert.count}</strong>
                {$t(`learning_analytics.views.alerts.${alert.key}`)}
              </span>
              <ArrowRightIcon class="size-3.5 shrink-0" />
            </a>
          {:else}
            <button
              type="button"
              onclick={() => runAlert(alert)}
              class={cn(
                'flex items-center gap-3 rounded-xl border p-3 text-left transition hover:brightness-95',
                toneClass[alert.tone]
              )}
            >
              <alert.icon class="custom size-5 shrink-0" />
              <span class="min-w-0 flex-1 text-xs leading-snug">
                <strong class="block text-xl leading-tight tabular-nums">{alert.count}</strong>
                {$t(`learning_analytics.views.alerts.${alert.key}`)}
              </span>
              <ArrowRightIcon class="size-3.5 shrink-0" />
            </button>
          {/if}
        {/each}
      </div>
    {:else if !pathLoading}
      <p class="ui:bg-success-soft ui:text-success-foreground flex items-center gap-2 rounded-xl p-3 text-sm">
        <CircleCheckIcon class="custom size-4 shrink-0" />{$t('learning_analytics.no_priorities')}
      </p>
    {/if}
  </section>

  <div class="grid gap-4 lg:grid-cols-2">
    <section class="ui:bg-card ui:shadow-card rounded-xl border p-5">
      <div class="flex items-center justify-between gap-2">
        <h2 class="flex items-center gap-2 text-sm font-semibold">
          <span class="ui:bg-info-soft ui:text-info-foreground grid size-7 place-items-center rounded-lg"
            ><BookOpenIcon class="custom size-4" /></span
          >{$t('learning_analytics.views.group_courses')}
        </h2>
        <button
          type="button"
          class="ui:text-primary inline-flex items-center gap-1 text-xs font-medium"
          onclick={() => onnavigate('courses')}
          >{$t('learning_analytics.views.see_details')}<ArrowRightIcon class="size-3.5" /></button
        >
      </div>
      <div class="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {@render metric($t('learning_analytics.enrolled_employees'), snapshot.enrolledEmployees)}
        {@render metric(
          $t('learning_analytics.completion_rate'),
          report.completionRate === null ? '—' : `${report.completionRate}%`,
          'success'
        )}
        {@render metric($t('learning_analytics.not_started'), snapshot.not_started)}
        {@render metric($t('learning_analytics.filters.overdue'), snapshot.overdue, snapshot.overdue ? 'danger' : null)}
      </div>
      <div class="mt-5 space-y-2">
        <div class="ui:bg-muted flex h-2 overflow-hidden rounded-full" aria-hidden="true">
          {#each states as state (state.key)}<span
              class={state.color}
              style:width={`${snapshot.assignments ? (state.count / snapshot.assignments) * 100 : 0}%`}
            ></span>{/each}
        </div>
        <div class="flex flex-wrap justify-between gap-2 text-[11px]">
          {#each states as state (state.key)}<span class="ui:text-muted-foreground inline-flex items-center gap-1.5"
              ><span class={`size-1.5 rounded-full ${state.color}`}></span>{$t(state.label)}<strong
                class="ui:text-foreground ml-1 font-medium tabular-nums">{state.count}</strong
              ></span
            >{/each}
        </div>
      </div>
    </section>

    <section class="ui:bg-card ui:shadow-card rounded-xl border p-5">
      <div class="flex items-center justify-between gap-2">
        <h2 class="flex items-center gap-2 text-sm font-semibold">
          <span class="grid size-7 place-items-center rounded-lg bg-violet-500/15 text-violet-700 dark:text-violet-300"
            ><RouteIcon class="custom size-4" /></span
          >{$t('learning_analytics.views.group_paths')}
        </h2>
        <button
          type="button"
          class="ui:text-primary inline-flex items-center gap-1 text-xs font-medium"
          onclick={() => onnavigate('paths')}
          >{$t('learning_analytics.views.see_details')}<ArrowRightIcon class="size-3.5" /></button
        >
      </div>
      {#if pathLoading && !pathData}
        <div class="mt-4 grid grid-cols-4 gap-4">
          {#each [0, 1, 2, 3] as index (index)}<Skeleton class="h-12 w-full" />{/each}
        </div>
      {:else}
        <div class="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {@render metric($t('learning_analytics.views.path_learners'), pathTotals?.learners ?? 0)}
          {@render metric(
            $t('learning_analytics.views.path_completion'),
            pathTotals?.completionRate == null ? '—' : `${pathTotals.completionRate}%`,
            'success'
          )}
          {@render metric(
            $t('onboarding_paths.report.kpi.average'),
            pathTotals?.averagePercent == null ? '—' : `${pathTotals.averagePercent}%`
          )}
          {@render metric(
            $t('onboarding_paths.report.kpi.overdue'),
            pathTotals?.overdue ?? 0,
            pathTotals?.overdue ? 'danger' : null
          )}
        </div>
        <div class="mt-5 space-y-2">
          <div class="ui:bg-muted flex h-2 overflow-hidden rounded-full" aria-hidden="true">
            <span
              class="bg-emerald-500"
              style:width={`${pathTotals?.members ? (pathTotals.completed / pathTotals.members) * 100 : 0}%`}
            ></span>
            <span
              class="bg-sky-500"
              style:width={`${pathTotals?.members ? (pathTotals.inProgress / pathTotals.members) * 100 : 0}%`}
            ></span>
          </div>
          <p class="ui:text-muted-foreground text-[11px]">
            {$t('learning_analytics.views.path_active_summary', {
              active: pathTotals?.activePaths ?? 0,
              memberships: pathTotals?.members ?? 0
            })}
          </p>
        </div>
      {/if}
    </section>
  </div>

  <div class="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
    <SectionCard title={$t('learning_analytics.activity_title')} description={$t('learning_analytics.activity_note')}>
      {#snippet action()}<span
          class="ui:bg-accent ui:text-accent-foreground rounded-md px-2 py-1 text-[10px] font-medium"
          >{$t('learning_analytics.timezone')}</span
        >{/snippet}
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <span class="ui:text-muted-foreground text-xs">{$t('learning_analytics.period')}</span>
        <RangePicker value={range} onChange={onrange} />
      </div>
      {#if activityLoading}
        <div class="space-y-4">
          <div class="grid grid-cols-3 gap-3">
            {#each [0, 1, 2] as index (index)}<Skeleton class="h-14 w-full" />{/each}
          </div>
          <Skeleton class="h-48 w-full rounded-lg" />
        </div>
      {:else}
        <div class="ui:border-border mb-5 grid grid-cols-3 gap-3 border-b pb-4">
          {@render metric($t('learning_analytics.active_learners'), report.activity.activeLearners)}
          {@render metric($t('learning_analytics.lessons'), report.activity.lessonsCompleted)}
          {@render metric($t('learning_analytics.submissions'), report.activity.submissions)}
        </div>
        <LearningActivityChart days={report.activity.daily} />
      {/if}
    </SectionCard>

    <SectionCard
      title={$t('learning_analytics.views.watchlist_title')}
      description={$t('learning_analytics.views.watchlist_note')}
    >
      <div class="space-y-5">
        <div>
          <h3
            class="ui:text-muted-foreground mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase"
          >
            <BookOpenIcon class="custom size-3.5" />{$t('learning_analytics.views.group_courses')}
          </h3>
          {#if watchCourses.length === 0}
            <p class="ui:text-muted-foreground text-xs">{$t('learning_analytics.views.watch_empty')}</p>
          {:else}
            <ul class="space-y-2">
              {#each watchCourses as entry (entry.course.id)}
                <li class="flex items-center gap-2 text-sm">
                  <span class="min-w-0 flex-1 truncate" title={entry.course.title}>{entry.course.title}</span>
                  {#if entry.course.overdue}
                    <span class="ui:bg-danger-soft ui:text-danger-foreground rounded px-1.5 text-[11px] tabular-nums"
                      >{entry.course.overdue} {$t('learning_analytics.views.overdue_short')}</span
                    >
                  {/if}
                  <strong class={cn('w-10 text-right text-xs tabular-nums', rateTone(entry.rate))}>{entry.rate}%</strong
                  >
                </li>
              {/each}
            </ul>
          {/if}
        </div>
        <div>
          <h3
            class="ui:text-muted-foreground mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase"
          >
            <RouteIcon class="custom size-3.5" />{$t('learning_analytics.views.group_paths')}
          </h3>
          {#if watchPaths.length === 0}
            <p class="ui:text-muted-foreground text-xs">{$t('learning_analytics.views.watch_empty')}</p>
          {:else}
            <ul class="space-y-2">
              {#each watchPaths as path (path.id)}
                <li class="flex items-center gap-2 text-sm">
                  {#if pathsPath}
                    <a
                      href={`${pathsPath}/${path.id}?tab=report`}
                      class="ui:hover:text-primary min-w-0 flex-1 truncate"
                      title={path.title}>{path.title}</a
                    >
                  {:else}
                    <span class="min-w-0 flex-1 truncate" title={path.title}>{path.title}</span>
                  {/if}
                  {#if path.overdue}
                    <span class="ui:bg-danger-soft ui:text-danger-foreground rounded px-1.5 text-[11px] tabular-nums"
                      >{path.overdue} {$t('learning_analytics.views.overdue_short')}</span
                    >
                  {/if}
                  <strong class={cn('w-10 text-right text-xs tabular-nums', rateTone(path.completionRate))}
                    >{path.completionRate ?? 0}%</strong
                  >
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      </div>
    </SectionCard>
  </div>
</div>
