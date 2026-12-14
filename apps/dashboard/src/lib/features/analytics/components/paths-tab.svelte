<script lang="ts">
  import * as Table from '@cio/ui/base/table';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import { Search } from '@cio/ui/custom/search';
  import { cn } from '@cio/ui/tools';
  import AlarmClockIcon from '@lucide/svelte/icons/alarm-clock';
  import ArrowUpRightIcon from '@lucide/svelte/icons/arrow-up-right';
  import BriefcaseIcon from '@lucide/svelte/icons/briefcase';
  import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
  import RouteIcon from '@lucide/svelte/icons/route';
  import ShieldAlertIcon from '@lucide/svelte/icons/shield-alert';
  import TrendingDownIcon from '@lucide/svelte/icons/trending-down';
  import UsersRoundIcon from '@lucide/svelte/icons/users-round';

  import PathStatusBadge from '$features/onboarding-paths/components/path-status-badge.svelte';
  import { foldText, shareWidth } from '$features/onboarding-paths/utils/path-report-utils';
  import type { OnboardingPathStatus } from '$features/onboarding-paths/utils/types';
  import { t } from '$lib/utils/functions/translations';
  import { rateTone } from '../utils/learning-analytics-utils';
  import type { PathAnalytics } from '../utils/types';
  import StatTile from './stat-tile.svelte';

  interface Props {
    data: PathAnalytics | null;
    loading: boolean;
    failed: boolean;
    pathsPath: string | null;
    onretry: () => void;
  }

  let { data, loading, failed, pathsPath, onretry }: Props = $props();

  type PathFilter = 'all' | 'ACTIVE' | 'attention';
  const PATH_FILTERS: PathFilter[] = ['all', 'ACTIVE', 'attention'];
  let filter = $state<PathFilter>('all');
  let search = $state('');

  const totals = $derived(data?.totals);
  const visiblePaths = $derived.by(() => {
    const needle = foldText(search);

    return (data?.paths ?? [])
      .filter((path) => {
        if (filter === 'ACTIVE' && path.status !== 'ACTIVE') return false;
        if (filter === 'attention' && !path.overdue && !path.dueSoon) return false;

        return !needle || foldText(path.title).includes(needle);
      })
      .sort((left, right) => right.overdue - left.overdue || right.members - left.members);
  });
</script>

<div class="space-y-4">
  {#if failed && !data}
    <Empty icon={RouteIcon} title={$t('learning_analytics.load_error')} variant="page">
      <Button variant="outline" onclick={onretry}>{$t('mp_workspace.retry')}</Button>
    </Empty>
  {:else}
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-5">
      <StatTile
        icon={RouteIcon}
        label={$t('learning_analytics.views.paths_active')}
        value={totals ? `${totals.activePaths}/${totals.paths}` : '—'}
        note={$t('learning_analytics.views.paths_active_note')}
        loading={loading && !data}
      />
      <StatTile
        icon={UsersRoundIcon}
        label={$t('learning_analytics.views.path_learners')}
        value={totals?.learners ?? 0}
        note={$t('learning_analytics.views.path_memberships', { count: totals?.members ?? 0 })}
        loading={loading && !data}
      />
      <StatTile
        icon={CircleCheckIcon}
        tone="success"
        label={$t('learning_analytics.views.path_completion')}
        value={totals?.completionRate == null ? '—' : `${totals.completionRate}%`}
        note={$t('learning_analytics.views.path_average', { percent: totals?.averagePercent ?? 0 })}
        loading={loading && !data}
      />
      <StatTile
        icon={ShieldAlertIcon}
        tone={totals?.overdue ? 'danger' : 'muted'}
        label={$t('onboarding_paths.report.kpi.overdue')}
        value={totals?.overdue ?? 0}
        note={$t('learning_analytics.views.path_overdue_note')}
        loading={loading && !data}
        onclick={totals?.overdue ? () => (filter = 'attention') : undefined}
      />
      <StatTile
        icon={AlarmClockIcon}
        tone={totals?.dueSoon ? 'warning' : 'muted'}
        label={$t('onboarding_paths.report.filters.due_soon')}
        value={totals?.dueSoon ?? 0}
        note={$t('learning_analytics.views.path_due_soon_note')}
        loading={loading && !data}
        onclick={totals?.dueSoon ? () => (filter = 'attention') : undefined}
      />
    </div>

    <section class="ui:bg-card ui:shadow-card overflow-hidden rounded-xl border" data-testid="learning-report-paths">
      <div class="flex flex-wrap items-start justify-between gap-4 p-5">
        <div class="space-y-1">
          <h2 class="text-sm font-semibold">{$t('learning_analytics.views.paths_title')}</h2>
          <p class="ui:text-muted-foreground text-xs leading-relaxed">{$t('learning_analytics.views.paths_note')}</p>
        </div>
        <Search placeholder={$t('learning_analytics.views.search_paths')} bind:value={search} />
      </div>
      <div class="flex flex-wrap gap-2 px-5 pb-4">
        {#each PATH_FILTERS as option (option)}
          <Button
            size="xs"
            variant={filter === option ? 'default' : 'outline'}
            aria-pressed={filter === option}
            onclick={() => (filter = option)}>{$t(`learning_analytics.views.path_filters.${option}`)}</Button
          >
        {/each}
      </div>
      {#if loading && !data}
        <div class="space-y-3 p-5">
          {#each [0, 1, 2] as index (index)}<Skeleton class="h-14 w-full" />{/each}
        </div>
      {:else if !data?.paths.length}
        <Empty
          icon={RouteIcon}
          title={$t('onboarding_paths.admin.empty_title')}
          description={$t('onboarding_paths.admin.empty_description')}
          class="md:p-6!"
        >
          {#if pathsPath}<Button variant="outline" size="sm" href={pathsPath}
              >{$t('learning_analytics.views.manage_paths')}</Button
            >{/if}
        </Empty>
      {:else if !visiblePaths.length}
        <Empty
          icon={RouteIcon}
          title={$t('mp_workspace.no_results')}
          description={$t('mp_workspace.adjust_search')}
          class="md:p-6!"
        />
      {:else}
        <div class="overflow-x-auto">
          <Table.Root class="min-w-[1040px] [&_th]:leading-snug [&_th]:whitespace-normal">
            <Table.Header>
              <Table.Row>
                <Table.Head class="w-[26%]">{$t('learning_analytics.views.path')}</Table.Head>
                <Table.Head class="text-right">{$t('onboarding_paths.report.kpi.members')}</Table.Head>
                <Table.Head class="min-w-44">{$t('onboarding_paths.report.distribution')}</Table.Head>
                <Table.Head class="text-right">{$t('onboarding_paths.report.kpi.completed')}</Table.Head>
                <Table.Head class="text-right">{$t('onboarding_paths.progress.overdue')}</Table.Head>
                <Table.Head class="text-right">{$t('onboarding_paths.report.filters.due_soon')}</Table.Head>
                <Table.Head class="w-[22%]">{$t('onboarding_paths.report.bottleneck')}</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {#each visiblePaths as path (path.id)}
                <Table.Row class={cn(path.overdue > 0 && 'bg-rose-50/60 dark:bg-rose-500/5')}>
                  <Table.Cell class="ui:whitespace-normal">
                    {#if pathsPath}
                      <a
                        href={`${pathsPath}/${path.id}?tab=report`}
                        class="ui:hover:text-primary inline-flex items-start gap-1.5 font-medium"
                        ><span class="line-clamp-2">{path.title}</span><ArrowUpRightIcon
                          class="ui:text-muted-foreground mt-0.5 size-3 shrink-0"
                        /></a
                      >
                    {:else}
                      <span class="line-clamp-2 font-medium">{path.title}</span>
                    {/if}
                    <div class="mt-1 flex flex-wrap items-center gap-1.5">
                      <PathStatusBadge status={path.status as OnboardingPathStatus} />
                      {#if path.jobRoleName}
                        <span class="ui:text-muted-foreground inline-flex items-center gap-1 text-[11px]"
                          ><BriefcaseIcon size={11} />{path.jobRoleName}</span
                        >
                      {/if}
                    </div>
                  </Table.Cell>
                  <Table.Cell class="text-right tabular-nums">{path.members}</Table.Cell>
                  <Table.Cell>
                    {#if path.members}
                      <div class="ui:bg-muted flex h-2 overflow-hidden rounded-full" aria-hidden="true">
                        <span class="bg-emerald-500" style:width={shareWidth(path.completed, path.members)}></span>
                        <span class="bg-sky-500" style:width={shareWidth(path.inProgress, path.members)}></span>
                      </div>
                      <p class="ui:text-muted-foreground mt-1 text-[11px] tabular-nums">
                        {$t('onboarding_paths.report.item_counts', {
                          done: path.completed,
                          inProgress: path.inProgress,
                          notStarted: path.notStarted
                        })}
                      </p>
                    {:else}
                      <span class="ui:text-muted-foreground text-xs">{$t('learning_analytics.views.no_members')}</span>
                    {/if}
                  </Table.Cell>
                  <Table.Cell class={cn('text-right font-semibold tabular-nums', rateTone(path.completionRate))}
                    >{path.completionRate === null ? '—' : `${path.completionRate}%`}</Table.Cell
                  >
                  <Table.Cell class="text-right tabular-nums"
                    >{#if path.overdue}<Badge variant="destructive">{path.overdue}</Badge>{:else}<span
                        class="ui:text-muted-foreground">0</span
                      >{/if}</Table.Cell
                  >
                  <Table.Cell class="text-right tabular-nums"
                    >{#if path.dueSoon}<Badge variant="warning">{path.dueSoon}</Badge>{:else}<span
                        class="ui:text-muted-foreground">0</span
                      >{/if}</Table.Cell
                  >
                  <Table.Cell class="ui:whitespace-normal">
                    {#if path.bottleneck && path.members && (path.bottleneck.completionRate ?? 0) < 100}
                      <span class="flex items-start gap-1.5 text-xs">
                        <TrendingDownIcon size={13} class="custom mt-0.5 shrink-0 text-rose-500" />
                        <span class="min-w-0">
                          <span class="line-clamp-2">{path.bottleneck.title}</span>
                          <span class={cn('font-semibold tabular-nums', rateTone(path.bottleneck.completionRate))}
                            >{path.bottleneck.completionRate}%</span
                          >
                        </span>
                      </span>
                    {:else}
                      <span class="ui:text-muted-foreground text-xs">—</span>
                    {/if}
                  </Table.Cell>
                </Table.Row>
              {/each}
            </Table.Body>
          </Table.Root>
        </div>
      {/if}
      <div class="ui:border-border ui:text-muted-foreground border-t px-5 py-3 text-[11px]">
        {$t('learning_analytics.views.paths_definition')}
      </div>
    </section>
  {/if}
</div>
