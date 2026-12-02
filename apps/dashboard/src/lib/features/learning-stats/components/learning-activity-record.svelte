<script lang="ts">
  import { untrack } from 'svelte';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { cn } from '@cio/ui/tools';
  import { t } from '$lib/utils/functions/translations';
  import { currentOrg } from '$lib/utils/store/org';

  import { learningStatsApi } from '../api/learning-stats.svelte';
  import ActivityHeatmap from './activity-heatmap.svelte';
  import LearningStreakCard from './learning-streak-card.svelte';

  interface Props {
    class?: string;
  }

  let { class: className = '' }: Props = $props();

  let loadedOrganization = $state('');
  const activity = $derived(learningStatsApi.activity);
  const isActivityLoading = $derived(!activity && !learningStatsApi.activityFailed);

  $effect(() => {
    const organizationId = $currentOrg.id;
    if (!organizationId || loadedOrganization === organizationId) return;

    loadedOrganization = organizationId;
    untrack(() => void learningStatsApi.loadActivity());
  });
</script>

<div class={cn('flex flex-col gap-5', className)} aria-busy={isActivityLoading}>
  {#if isActivityLoading}
    <Skeleton class="h-52 w-full rounded-xl" />
    <Skeleton class="h-32 w-full rounded-xl" />
  {:else if learningStatsApi.activityFailed || !activity}
    <div
      role="alert"
      class="ui:bg-danger-soft ui:text-danger-foreground flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
    >
      <p class="text-sm">{$t('learning_stats.activity.load_error')}</p>
      <Button variant="outline" size="sm" onclick={() => learningStatsApi.loadActivity()}
        >{$t('learning_stats.activity.retry')}</Button
      >
    </div>
  {:else}
    <LearningStreakCard {activity} />
    <div class="space-y-3">
      <h3 class="text-sm font-semibold">{$t('learning_stats.heatmap.title')}</h3>
      <ActivityHeatmap days={activity.days} />
      {#if !activity.days.length}
        <p class="ui:text-muted-foreground text-xs">{$t('learning_stats.heatmap.empty')}</p>
      {/if}
    </div>
  {/if}
</div>
