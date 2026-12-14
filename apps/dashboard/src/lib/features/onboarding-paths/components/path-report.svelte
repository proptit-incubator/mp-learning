<script lang="ts">
  import * as Table from '@cio/ui/base/table';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { Progress } from '@cio/ui/base/progress';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import { Search } from '@cio/ui/custom/search';
  import { cn } from '@cio/ui/tools';
  import AlarmClockIcon from '@lucide/svelte/icons/alarm-clock';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
  import CircleDashedIcon from '@lucide/svelte/icons/circle-dashed';
  import GaugeIcon from '@lucide/svelte/icons/gauge';
  import LoaderIcon from '@lucide/svelte/icons/loader';
  import ShieldAlertIcon from '@lucide/svelte/icons/shield-alert';
  import TargetIcon from '@lucide/svelte/icons/target';
  import TrendingDownIcon from '@lucide/svelte/icons/trending-down';
  import UsersRoundIcon from '@lucide/svelte/icons/users-round';
  import type { Component } from 'svelte';

  import RefreshButton from '$features/analytics/components/refresh-button.svelte';
  import ExportMenu from '$features/ui/export/export-menu.svelte';
  import { getIntlLocale } from '$lib/utils/functions/intl-locale';
  import { t } from '$lib/utils/functions/translations';
  import { onboardingPathsApi } from '../api/onboarding-paths.svelte';
  import { formatDueDay, STAGE_KIND_TONE, stageDisplayTitle } from '../utils/onboarding-path-utils';
  import {
    buildPathLearnersExport,
    completionBarTone,
    completionTone,
    countLearners,
    filterLearners,
    LEARNER_FILTERS,
    LEARNER_STATE_VARIANT,
    shareWidth
  } from '../utils/path-report-utils';
  import type {
    LearnerFilter,
    OnboardingPathReport,
    OnboardingPathReportLearner,
    OnboardingPathStageKind
  } from '../utils/types';

  interface Props {
    pathId: string;
  }

  let { pathId }: Props = $props();

  let report = $state<OnboardingPathReport | null>(null);
  let loading = $state(true);
  let filter = $state<LearnerFilter>('all');
  let search = $state('');
  let loadedPathId = '';

  const summary = $derived(report?.summary);
  const learners = $derived(report?.learners ?? []);
  const visibleLearners = $derived(filterLearners(learners, filter, search));
  const rankedItems = $derived(
    [...(report?.items ?? [])].sort((left, right) => (left.completionRate ?? 101) - (right.completionRate ?? 101))
  );
  const bottleneckId = $derived(
    rankedItems.find((item) => item.isRequired && item.completionRate !== null && item.completionRate < 100)?.id ?? null
  );
  const stageTitleById = $derived(
    new Map((report?.stages ?? []).map((stage) => [stage.id, stageDisplayTitle(stage, (key) => $t(key))]))
  );
  const hasAlerts = $derived(Boolean(summary && (summary.overdue || summary.dueSoon || summary.notStarted)));

  const kpis = $derived.by(() => {
    if (!summary) return [];

    const tiles: {
      key: string;
      icon: Component;
      value: string | number;
      tone: 'info' | 'success' | 'warning' | 'danger' | 'muted';
      filter: LearnerFilter | null;
    }[] = [
      { key: 'members', icon: UsersRoundIcon, value: summary.members, tone: 'info', filter: 'all' },
      {
        key: 'completed',
        icon: CircleCheckIcon,
        value: summary.completionRate === null ? '—' : `${summary.completionRate}%`,
        tone: 'success',
        filter: 'COMPLETED'
      },
      { key: 'in_progress', icon: LoaderIcon, value: summary.inProgress, tone: 'info', filter: 'IN_PROGRESS' },
      { key: 'not_started', icon: CircleDashedIcon, value: summary.notStarted, tone: 'muted', filter: 'NOT_STARTED' },
      {
        key: 'overdue',
        icon: ShieldAlertIcon,
        value: summary.overdue,
        tone: summary.overdue ? 'danger' : 'muted',
        filter: 'overdue'
      },
      {
        key: 'average',
        icon: GaugeIcon,
        value: summary.averagePercent === null ? '—' : `${summary.averagePercent}%`,
        tone: 'info',
        filter: null
      }
    ];

    return tiles;
  });

  $effect(() => {
    if (pathId === loadedPathId) return;

    loadedPathId = pathId;
    void load();
  });

  async function load() {
    loading = true;
    report = await onboardingPathsApi.getReport(pathId);
    loading = false;
  }

  function pickFilter(next: LearnerFilter) {
    filter = next;
    document.getElementById('path-report-learners')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function learnerStage(learner: OnboardingPathReportLearner): string {
    if (learner.state === 'COMPLETED') return $t('onboarding_paths.report.all_stages_done');
    if (!learner.currentStage) return '—';

    return stageDisplayTitle(learner.currentStage, (key) => $t(key));
  }

  function dueLabel(learner: OnboardingPathReportLearner): string {
    if (!learner.dueDate) return '—';
    if (learner.isOverdue && learner.daysLeft !== null) {
      return $t('onboarding_paths.report.overdue_by', { days: Math.abs(learner.daysLeft) });
    }
    if (learner.isDueSoon && learner.daysLeft !== null) {
      return learner.daysLeft === 0
        ? $t('onboarding_paths.report.due_today')
        : $t('onboarding_paths.report.days_left', { days: learner.daysLeft });
    }

    return formatDueDay(learner.dueDate);
  }

  function formatUpdated(value: string) {
    return new Intl.DateTimeFormat(getIntlLocale(), {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Ho_Chi_Minh'
    }).format(new Date(value));
  }

  const exportDocument = $derived(
    buildPathLearnersExport(
      visibleLearners,
      $t('onboarding_paths.report.export_title', { path: report?.path.title ?? '' }),
      {
        employee: $t('onboarding_paths.members.table.name'),
        code: $t('employees.code'),
        department: $t('onboarding_paths.members.table.department'),
        stage: $t('onboarding_paths.report.current_stage'),
        progress: $t('onboarding_paths.members.table.progress'),
        due: $t('onboarding_paths.members.table.due_date'),
        state: $t('onboarding_paths.members.table.status'),
        overdue: $t('onboarding_paths.progress.overdue')
      },
      {
        state: (state) => $t(`onboarding_paths.report.state.${state}`),
        stage: learnerStage,
        yes: $t('onboarding_paths.report.yes')
      }
    )
  );
</script>

{#snippet stateBar(done: number, inProgress: number, notStarted: number)}
  {@const total = done + inProgress + notStarted}
  <div class="ui:bg-muted flex h-2 w-full overflow-hidden rounded-full" aria-hidden="true">
    <span class="bg-emerald-500" style:width={shareWidth(done, total)}></span>
    <span class="bg-sky-500" style:width={shareWidth(inProgress, total)}></span>
  </div>
{/snippet}

<div class="space-y-5" data-testid="onboarding-path-report">
  <div class="flex flex-wrap items-end justify-between gap-3">
    <div class="space-y-1">
      <h2 class="text-base font-semibold">{$t('onboarding_paths.report.title')}</h2>
      <p class="ui:text-muted-foreground text-xs">
        {$t('onboarding_paths.report.subtitle')}
        {#if report}
          · {$t('learning_analytics.updated', { time: formatUpdated(report.generatedAt) })}
        {/if}
      </p>
      {#if report?.scope === 'reports'}
        <p class="ui:text-muted-foreground text-xs">{$t('onboarding_paths.report.scope_reports')}</p>
      {/if}
    </div>
    <div class="flex items-center gap-2">
      <ExportMenu
        document={exportDocument}
        estimatedRowCount={visibleLearners.length}
        disabled={!visibleLearners.length}
        testId="onboarding-path-report-export"
      />
      <RefreshButton {loading} onClick={load} />
    </div>
  </div>

  {#if loading && !report}
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-6">
      {#each [0, 1, 2, 3, 4, 5] as index (index)}<Skeleton class="h-28 w-full rounded-xl" />{/each}
    </div>
    <Skeleton class="h-64 w-full rounded-xl" />
  {:else if !report || !summary}
    <Empty icon={TrendingDownIcon} title={$t('onboarding_paths.errors.load_failed')} variant="page">
      <Button variant="outline" onclick={load}>{$t('mp_workspace.retry')}</Button>
    </Empty>
  {:else if summary.members === 0}
    <Empty
      icon={UsersRoundIcon}
      title={$t('onboarding_paths.report.empty_title')}
      description={$t('onboarding_paths.report.empty_description')}
      variant="page"
    />
  {:else}
    {#if hasAlerts}
      <section
        class="grid gap-2 sm:grid-cols-3"
        aria-label={$t('onboarding_paths.report.attention')}
        data-testid="onboarding-path-report-alerts"
      >
        {#if summary.overdue}
          <button
            type="button"
            class="ui:bg-danger-soft ui:text-danger-foreground flex items-center gap-3 rounded-xl border border-rose-200 p-3 text-left transition hover:brightness-95 dark:border-rose-500/30"
            onclick={() => pickFilter('overdue')}
          >
            <ShieldAlertIcon size={20} class="custom shrink-0" />
            <span class="min-w-0 flex-1 text-sm">
              <strong class="block text-lg leading-tight tabular-nums">{summary.overdue}</strong>
              {$t('onboarding_paths.report.alert_overdue')}
            </span>
          </button>
        {/if}
        {#if summary.dueSoon}
          <button
            type="button"
            class="ui:bg-warning-soft ui:text-warning-foreground flex items-center gap-3 rounded-xl border border-amber-200 p-3 text-left transition hover:brightness-95 dark:border-amber-500/30"
            onclick={() => pickFilter('due_soon')}
          >
            <AlarmClockIcon size={20} class="custom shrink-0" />
            <span class="min-w-0 flex-1 text-sm">
              <strong class="block text-lg leading-tight tabular-nums">{summary.dueSoon}</strong>
              {$t('onboarding_paths.report.alert_due_soon')}
            </span>
          </button>
        {/if}
        {#if summary.notStarted}
          <button
            type="button"
            class="ui:bg-info-soft ui:text-info-foreground flex items-center gap-3 rounded-xl border border-blue-200 p-3 text-left transition hover:brightness-95 dark:border-blue-500/30"
            onclick={() => pickFilter('NOT_STARTED')}
          >
            <CircleDashedIcon size={20} class="custom shrink-0" />
            <span class="min-w-0 flex-1 text-sm">
              <strong class="block text-lg leading-tight tabular-nums">{summary.notStarted}</strong>
              {$t('onboarding_paths.report.alert_not_started')}
            </span>
          </button>
        {/if}
      </section>
    {:else}
      <p class="ui:bg-success-soft ui:text-success-foreground flex items-center gap-2 rounded-xl p-3 text-sm">
        <CircleCheckIcon size={16} class="custom shrink-0" />
        {$t('onboarding_paths.report.all_on_track')}
      </p>
    {/if}

    <section class="grid grid-cols-2 gap-3 lg:grid-cols-6" aria-label={$t('onboarding_paths.report.kpis')}>
      {#each kpis as kpi (kpi.key)}
        <svelte:element
          this={kpi.filter ? 'button' : 'div'}
          type={kpi.filter ? 'button' : undefined}
          role={kpi.filter ? undefined : 'group'}
          class={cn(
            'ui:bg-card ui:shadow-card flex flex-col gap-3 rounded-xl border p-4 text-left',
            kpi.filter && 'ui:hover:border-primary/40 transition-colors',
            kpi.tone === 'danger' && 'border-rose-300 dark:border-rose-500/40'
          )}
          onclick={kpi.filter ? () => pickFilter(kpi.filter!) : undefined}
        >
          <div class="flex items-start justify-between gap-2">
            <span class="ui:text-muted-foreground text-xs font-medium"
              >{$t(`onboarding_paths.report.kpi.${kpi.key}`)}</span
            >
            <span class="kpi-icon" data-tone={kpi.tone}><kpi.icon class="custom size-4" /></span>
          </div>
          <span
            class={cn(
              'text-[26px] leading-none font-semibold tabular-nums',
              kpi.tone === 'danger' && 'ui:text-danger-foreground'
            )}>{kpi.value}</span
          >
        </svelte:element>
      {/each}
    </section>

    <section class="ui:bg-card ui:shadow-card rounded-xl border p-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h3 class="text-sm font-semibold">{$t('onboarding_paths.report.distribution')}</h3>
        <div class="flex flex-wrap gap-3 text-xs">
          <span class="inline-flex items-center gap-1.5"
            ><span class="size-2 rounded-full bg-emerald-500"></span>{$t('onboarding_paths.report.state.COMPLETED')}
            <strong class="tabular-nums">{summary.completed}</strong></span
          >
          <span class="inline-flex items-center gap-1.5"
            ><span class="size-2 rounded-full bg-sky-500"></span>{$t('onboarding_paths.report.state.IN_PROGRESS')}
            <strong class="tabular-nums">{summary.inProgress}</strong></span
          >
          <span class="inline-flex items-center gap-1.5"
            ><span class="ui:bg-muted-foreground/30 size-2 rounded-full"></span>{$t(
              'onboarding_paths.report.state.NOT_STARTED'
            )}
            <strong class="tabular-nums">{summary.notStarted}</strong></span
          >
        </div>
      </div>
      <div class="mt-3">{@render stateBar(summary.completed, summary.inProgress, summary.notStarted)}</div>
    </section>

    <div class="grid items-start gap-4 xl:grid-cols-2">
      <section class="ui:bg-card ui:shadow-card rounded-xl border p-5">
        <h3 class="text-sm font-semibold">{$t('onboarding_paths.report.stages_title')}</h3>
        <p class="ui:text-muted-foreground mt-1 text-xs">{$t('onboarding_paths.report.stages_note')}</p>
        <div class="ui:text-muted-foreground mt-2 flex flex-wrap gap-3 text-[11px]">
          <span class="inline-flex items-center gap-1.5"
            ><span class="size-2 rounded-full bg-emerald-500"></span>{$t(
              'onboarding_paths.report.state.COMPLETED'
            )}</span
          >
          <span class="inline-flex items-center gap-1.5"
            ><span class="size-2 rounded-full bg-sky-500"></span>{$t('onboarding_paths.report.state.IN_PROGRESS')}</span
          >
          <span class="inline-flex items-center gap-1.5"
            ><span class="ui:bg-muted-foreground/30 size-2 rounded-full"></span>{$t(
              'onboarding_paths.report.state.NOT_STARTED'
            )}</span
          >
        </div>
        <ol class="mt-4 space-y-4">
          {#each report.stages as stage, stageIndex (stage.id)}
            {@const tone = STAGE_KIND_TONE[stage.kind as OnboardingPathStageKind]}
            <li>
              <div class="mb-1.5 flex items-center justify-between gap-3">
                <span class="flex min-w-0 items-center gap-2">
                  <span
                    class={cn(
                      'flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                      tone?.bubble
                    )}>{stageIndex + 1}</span
                  >
                  <span class="truncate text-sm font-medium">{stageTitleById.get(stage.id)}</span>
                </span>
                <span class="flex shrink-0 items-baseline gap-2 text-xs">
                  <span class="ui:text-muted-foreground tabular-nums">{stage.done}/{summary.members}</span>
                  <strong class={cn('tabular-nums', completionTone(stage.completionRate))}
                    >{stage.completionRate ?? 0}%</strong
                  >
                </span>
              </div>
              {@render stateBar(stage.done, stage.inProgress, stage.notStarted)}
            </li>
          {/each}
        </ol>
      </section>

      <section class="ui:bg-card ui:shadow-card rounded-xl border p-5">
        <h3 class="text-sm font-semibold">{$t('onboarding_paths.report.items_title')}</h3>
        <p class="ui:text-muted-foreground mt-1 text-xs">{$t('onboarding_paths.report.items_note')}</p>
        {#if rankedItems.length === 0}
          <p class="ui:text-muted-foreground mt-6 text-center text-sm">{$t('onboarding_paths.report.no_items')}</p>
        {:else}
          <ul class="mt-4 max-h-[26rem] space-y-3 overflow-y-auto pr-1">
            {#each rankedItems as item (item.id)}
              <li
                class={cn(
                  'rounded-lg p-2.5',
                  item.id === bottleneckId ? 'ui:bg-danger-soft/60 ring-1 ring-rose-300 dark:ring-rose-500/40' : ''
                )}
              >
                <div class="mb-1.5 flex items-start justify-between gap-3">
                  <span class="flex min-w-0 items-start gap-2">
                    {#if item.kind === 'COURSE'}
                      <BookOpenIcon size={14} class="ui:text-muted-foreground custom mt-0.5 shrink-0" />
                    {:else}
                      <TargetIcon size={14} class="ui:text-muted-foreground custom mt-0.5 shrink-0" />
                    {/if}
                    <span class="min-w-0">
                      <span class="line-clamp-2 text-sm leading-snug">{item.title}</span>
                      <span class="ui:text-muted-foreground mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                        {stageTitleById.get(item.stageId) ?? ''}
                        {#if !item.isRequired}· {$t('onboarding_paths.report.optional')}{/if}
                        {#if item.id === bottleneckId}
                          <Badge variant="destructive" class="text-[10px]">
                            <TrendingDownIcon />{$t('onboarding_paths.report.bottleneck')}
                          </Badge>
                        {/if}
                      </span>
                    </span>
                  </span>
                  <strong class={cn('shrink-0 text-xs tabular-nums', completionTone(item.completionRate))}
                    >{item.completionRate ?? 0}%</strong
                  >
                </div>
                <div class="ui:bg-muted h-1.5 overflow-hidden rounded-full">
                  <div
                    class={cn('h-full rounded-full', completionBarTone(item.completionRate))}
                    style:width={`${item.completionRate ?? 0}%`}
                  ></div>
                </div>
                <p class="ui:text-muted-foreground mt-1 text-[11px] tabular-nums">
                  {$t('onboarding_paths.report.item_counts', {
                    done: item.done,
                    inProgress: item.inProgress,
                    notStarted: item.notStarted
                  })}
                </p>
              </li>
            {/each}
          </ul>
        {/if}
      </section>
    </div>

    {#if report.departments.length > 1}
      <section class="ui:bg-card ui:shadow-card overflow-hidden rounded-xl border">
        <div class="p-5 pb-3">
          <h3 class="text-sm font-semibold">{$t('onboarding_paths.report.departments_title')}</h3>
          <p class="ui:text-muted-foreground mt-1 text-xs">{$t('onboarding_paths.report.departments_note')}</p>
        </div>
        <Table.Root>
          <Table.Header>
            <Table.Row>
              <Table.Head>{$t('onboarding_paths.members.table.department')}</Table.Head>
              <Table.Head class="text-right">{$t('onboarding_paths.report.kpi.members')}</Table.Head>
              <Table.Head class="text-right">{$t('onboarding_paths.report.state.COMPLETED')}</Table.Head>
              <Table.Head class="text-right">{$t('onboarding_paths.progress.overdue')}</Table.Head>
              <Table.Head class="min-w-40">{$t('onboarding_paths.report.kpi.average')}</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each report.departments as department (department.departmentId ?? 'none')}
              <Table.Row>
                <Table.Cell class="font-medium"
                  >{department.department || $t('learning_analytics.departments.none')}</Table.Cell
                >
                <Table.Cell class="text-right tabular-nums">{department.members}</Table.Cell>
                <Table.Cell class="text-right tabular-nums">{department.completed}</Table.Cell>
                <Table.Cell class="text-right tabular-nums">
                  {#if department.overdue}<Badge variant="destructive">{department.overdue}</Badge>{:else}0{/if}
                </Table.Cell>
                <Table.Cell>
                  <div class="flex items-center gap-2">
                    <Progress value={department.averagePercent ?? 0} class="h-1.5 flex-1" />
                    <span class="w-9 text-right text-xs tabular-nums">{department.averagePercent ?? 0}%</span>
                  </div>
                </Table.Cell>
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
      </section>
    {/if}

    <section
      id="path-report-learners"
      class="ui:bg-card ui:shadow-card scroll-mt-20 overflow-hidden rounded-xl border"
      data-testid="onboarding-path-report-learners"
    >
      <div class="flex flex-wrap items-start justify-between gap-3 p-5 pb-3">
        <div>
          <h3 class="text-sm font-semibold">{$t('onboarding_paths.report.learners_title')}</h3>
          <p class="ui:text-muted-foreground mt-1 text-xs">{$t('onboarding_paths.report.learners_note')}</p>
        </div>
        <Search placeholder={$t('onboarding_paths.members.search')} bind:value={search} />
      </div>
      <div class="flex flex-wrap gap-2 px-5 pb-4" role="toolbar">
        {#each LEARNER_FILTERS as option (option)}
          {@const count = countLearners(learners, option)}
          <Button
            size="xs"
            variant={filter === option ? 'default' : 'outline'}
            aria-pressed={filter === option}
            onclick={() => (filter = option)}
            class={cn(option === 'overdue' && count > 0 && filter !== option && 'border-rose-300 text-rose-700')}
          >
            {$t(`onboarding_paths.report.filters.${option}`)}
            <span class="tabular-nums opacity-70">{count}</span>
          </Button>
        {/each}
      </div>
      {#if visibleLearners.length === 0}
        <p class="ui:text-muted-foreground border-t px-5 py-10 text-center text-sm">
          {$t('onboarding_paths.report.no_learners')}
        </p>
      {:else}
        <div class="overflow-x-auto">
          <Table.Root class="min-w-[860px]">
            <Table.Header>
              <Table.Row>
                <Table.Head>{$t('onboarding_paths.members.table.name')}</Table.Head>
                <Table.Head>{$t('onboarding_paths.report.current_stage')}</Table.Head>
                <Table.Head class="min-w-44">{$t('onboarding_paths.members.table.progress')}</Table.Head>
                <Table.Head>{$t('onboarding_paths.members.table.due_date')}</Table.Head>
                <Table.Head>{$t('onboarding_paths.members.table.status')}</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each visibleLearners as learner (learner.employeeId)}
                <Table.Row class={cn(learner.isOverdue && 'bg-rose-50/60 dark:bg-rose-500/5')}>
                  <Table.Cell>
                    <span class="block font-medium">{learner.fullname}</span>
                    <span class="ui:text-muted-foreground block text-xs">
                      {learner.employeeCode}{learner.department ? ` · ${learner.department}` : ''}
                    </span>
                  </Table.Cell>
                  <Table.Cell class="ui:whitespace-normal max-w-56">
                    <span class="block text-sm">{learnerStage(learner)}</span>
                    {#if learner.nextItem}
                      <span class="ui:text-muted-foreground line-clamp-1 text-xs">
                        {$t('onboarding_paths.report.next_item', { title: learner.nextItem.title })}
                      </span>
                    {/if}
                  </Table.Cell>
                  <Table.Cell>
                    <div class="flex items-center gap-2">
                      <Progress value={learner.percent} class="h-1.5 flex-1" />
                      <span class="w-20 shrink-0 text-xs tabular-nums">
                        {learner.doneCount}/{learner.requiredCount} · {learner.percent}%
                      </span>
                    </div>
                  </Table.Cell>
                  <Table.Cell>
                    <span
                      class={cn(
                        'text-sm tabular-nums',
                        learner.isOverdue && 'ui:text-danger-foreground font-semibold',
                        learner.isDueSoon && 'ui:text-warning-foreground font-medium'
                      )}>{dueLabel(learner)}</span
                    >
                  </Table.Cell>
                  <Table.Cell>
                    <span class="flex flex-wrap gap-1">
                      <Badge variant={LEARNER_STATE_VARIANT[learner.state]}>
                        {$t(`onboarding_paths.report.state.${learner.state}`)}
                      </Badge>
                      {#if learner.isOverdue}
                        <Badge variant="destructive">{$t('onboarding_paths.progress.overdue')}</Badge>
                      {:else if learner.isDueSoon}
                        <Badge variant="warning">{$t('onboarding_paths.report.filters.due_soon')}</Badge>
                      {/if}
                      {#if learner.source === 'SELF'}
                        <Badge variant="outline">{$t('onboarding_paths.members.self_joined')}</Badge>
                      {/if}
                    </span>
                  </Table.Cell>
                </Table.Row>
              {/each}
            </Table.Body>
          </Table.Root>
        </div>
      {/if}
    </section>
  {/if}
</div>

<style>
  .kpi-icon {
    display: grid;
    width: 2rem;
    height: 2rem;
    flex-shrink: 0;
    place-items: center;
    border-radius: 0.6rem;
    background: var(--info-soft);
    color: var(--info-foreground);
  }
  .kpi-icon[data-tone='success'] {
    background: var(--success-soft);
    color: var(--success-foreground);
  }
  .kpi-icon[data-tone='warning'] {
    background: var(--warning-soft);
    color: var(--warning-foreground);
  }
  .kpi-icon[data-tone='danger'] {
    background: var(--danger-soft);
    color: var(--danger-foreground);
  }
  .kpi-icon[data-tone='muted'] {
    background: var(--muted);
    color: var(--muted-foreground);
  }
</style>
