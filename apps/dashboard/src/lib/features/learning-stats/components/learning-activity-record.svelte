<script lang="ts">
  import { untrack } from 'svelte';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { cn } from '@cio/ui/tools';
  import CalendarCheckIcon from '@lucide/svelte/icons/calendar-check';
  import CalendarHeartIcon from '@lucide/svelte/icons/calendar-heart';
  import { t } from '$lib/utils/functions/translations';
  import { currentOrg } from '$lib/utils/store/org';

  import { learningStatsApi } from '../api/learning-stats.svelte';
  import { formatLearningDay } from '../utils/heatmap-utils';
  import ActivityHeatmap from './activity-heatmap.svelte';
  import LearningStatTile from './learning-stat-tile.svelte';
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
    <div class="grid gap-3 md:grid-cols-2">
      <Skeleton class="h-28 w-full rounded-xl md:col-span-2" />
      {#each [0, 1] as index (index)}<Skeleton class="h-24 w-full rounded-xl" />{/each}
    </div>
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
    <div class="grid gap-3 md:grid-cols-2">
      <div class="md:col-span-2"><LearningStreakCard streak={activity.streak} /></div>
      <LearningStatTile
        icon={CalendarCheckIcon}
        label={$t('learning_stats.stats.active_days')}
        value={activity.activeDays}
        unit={$t('learning_stats.stats.days_unit')}
        hint={$t('learning_stats.stats.active_days_hint')}
      />
      <LearningStatTile
        icon={CalendarHeartIcon}
        label={$t('learning_stats.stats.days_joined')}
        value={activity.daysSinceJoined}
        unit={$t('learning_stats.stats.days_unit')}
        hint={activity.joinedAt
          ? $t('learning_stats.stats.joined_on', { date: formatLearningDay(activity.joinedAt) })
          : ''}
      />
    </div>
    <div class="space-y-3">
      <h3 class="text-sm font-semibold">{$t('learning_stats.heatmap.title')}</h3>
      <ActivityHeatmap days={activity.days} />
      {#if !activity.days.length}
        <p class="ui:text-muted-foreground text-xs">{$t('learning_stats.heatmap.empty')}</p>
      {/if}
    </div>
  {/if}
</div>
