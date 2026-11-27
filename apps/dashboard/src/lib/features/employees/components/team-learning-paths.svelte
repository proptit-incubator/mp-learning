<script lang="ts">
  import LearningPathProgressPanel from './learning-path-progress-panel.svelte';
  import { classroomio } from '$lib/utils/services/api';
  import { t } from '$lib/utils/functions/translations';
  import { onMount } from 'svelte';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import SectionCard from '$features/ui/section-card.svelte';
  import type { TeamTrainingActions, TeamTrainingStatus } from '../utils/types';

  let paths = $state<{ id: string; title: string; archivedAt?: string | null }[]>([]);
  let report = $state<ReturnType<typeof LearningPathProgressPanel>>();
  let actions = $state<TeamTrainingActions | null>(null);
  let actionsLoading = $state(true);
  let actionsFailed = $state(false);
  let actionsController: AbortController | null = null;
  const statuses = ['overdue', 'renewing', 'dueSoon'] as const;
  const summaryKeys = ['assigned', ...statuses] as const;
  const metricLabels = $derived({
    assigned: $t('learning_paths.report.metric_assigned'),
    overdue: $t('learning_paths.report.metric_overdue'),
    renewing: $t('learning_paths.report.metric_renewing'),
    dueSoon: $t('learning_paths.report.metric_dueSoon')
  } satisfies Record<'assigned' | TeamTrainingStatus, string>);
  let loading = $state(true);
  let failed = $state(false);
  let controller: AbortController | null = null;

  onMount(() => {
    void load();
    void loadActions();
    return () => {
      controller?.abort();
      actionsController?.abort();
    };
  });

  async function loadActions() {
    actionsController?.abort();
    const request = new AbortController();
    actionsController = request;
    actionsLoading = true;
    actionsFailed = false;
    try {
      const response = await classroomio['learning-paths']['team-actions'].$get(
        {},
        { init: { signal: request.signal } }
      );
      const result = await response.json();
      if (request.signal.aborted) return;

      actions = result.success ? result.data : null;
      actionsFailed = !result.success;
    } catch {
      if (!request.signal.aborted) actionsFailed = true;
    } finally {
      if (!request.signal.aborted) actionsLoading = false;
    }
  }

  function openAction(pathId: string, status: TeamTrainingStatus) {
    void report?.openAction(pathId, status);
  }

  async function load() {
    controller?.abort();
    const request = new AbortController();
    controller = request;
    loading = true;
    failed = false;
    try {
      const response = await classroomio['learning-paths'].team.$get({}, { init: { signal: request.signal } });
      const result = await response.json();
      if (request.signal.aborted) return;

      if (result.success) paths = result.data;
      else failed = true;
    } catch {
      if (!request.signal.aborted) failed = true;
    } finally {
      if (!request.signal.aborted) loading = false;
    }
  }
</script>

<div class="mb-6 min-w-0 space-y-4" data-testid="team-learning-paths">
  <SectionCard
    title={$t('learning_paths.action_center.title')}
    description={$t('learning_paths.action_center.description')}
  >
    {#if actionsLoading}
      <div
        class="grid grid-cols-2 gap-2 sm:grid-cols-4"
        aria-label={$t('learning_paths.report.team_loading')}
        role="status"
      >
        {#each [0, 1, 2, 3] as index (index)}<Skeleton class="h-20" />{/each}
      </div>
    {:else if actionsFailed || !actions}
      <div class="space-y-2" role="alert">
        <p class="text-sm">{$t('learning_paths.action_center.error')}</p>
        <Button size="sm" variant="outline" onclick={loadActions}>{$t('mp_workspace.retry')}</Button>
      </div>
    {:else}
      <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {#each summaryKeys as key (key)}
          <div class="ui:bg-muted/30 min-w-0 rounded-lg border p-3">
            <p
              class="text-2xl font-semibold tabular-nums {key === 'overdue'
                ? 'ui:text-danger-foreground'
                : key === 'assigned'
                  ? ''
                  : 'ui:text-warning-foreground'}"
            >
              {actions.summary[key]}
            </p>
            <p class="ui:text-muted-foreground text-xs">{metricLabels[key]}</p>
          </div>
        {/each}
      </div>
      {#if !actions.summary.assigned}
        <p class="ui:text-muted-foreground mt-4 text-sm">{$t('learning_paths.report.team_empty')}</p>
      {:else if !actions.actions.length}
        <p class="ui:text-success-foreground mt-4 text-sm">{$t('learning_paths.action_center.clear')}</p>
      {:else}
        <h3 class="mt-5 text-sm font-semibold">{$t('learning_paths.action_center.priority')}</h3>
        <p class="ui:text-muted-foreground mt-1 text-xs">
          {$t('learning_paths.action_center.showing', {
            shown: actions.actions.length,
            total: actions.summary.attentionPaths
          })}
        </p>
        <div class="mt-3 grid gap-3 lg:grid-cols-2">
          {#each actions.actions as action (action.id)}
            <article class="ui:bg-card min-w-0 rounded-lg border p-3">
              <h4 class="font-medium break-words">{action.title}</h4>
              {#if action.archivedAt}<p class="ui:text-muted-foreground text-xs">
                  {$t('learning_paths.lifecycle.archived')}
                </p>{/if}
              <div class="mt-3 flex flex-col gap-2">
                {#each statuses as status (status)}
                  {#if action[status] > 0}
                    <Button
                      variant="outline"
                      class="min-h-10 w-full justify-between text-left whitespace-normal"
                      disabled={!report || !paths.some((path) => path.id === action.id)}
                      onclick={() => openAction(action.id, status)}
                    >
                      <span>{metricLabels[status]}</span>
                      <span class="font-semibold tabular-nums">{action[status]} →</span>
                    </Button>
                  {/if}
                {/each}
              </div>
            </article>
          {/each}
        </div>
      {/if}
    {/if}
  </SectionCard>
  {#if loading}
    <p class="ui:text-muted-foreground text-sm" role="status">{$t('learning_paths.report.team_loading')}</p>
  {:else if failed}
    <p class="text-sm" role="alert">
      {$t('learning_paths.load_error')}
      <button class="ui:text-primary underline" type="button" onclick={load}>{$t('mp_workspace.retry')}</button>
    </p>
  {:else if paths.length}
    <LearningPathProgressPanel bind:this={report} {paths} team />
  {:else}
    <p class="ui:text-muted-foreground text-sm">{$t('learning_paths.report.team_empty')}</p>
  {/if}
</div>
