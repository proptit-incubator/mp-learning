<script lang="ts">
  import { untrack } from 'svelte';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
  import TrophyIcon from '@lucide/svelte/icons/trophy';
  import SectionCard from '$features/ui/section-card.svelte';
  import { t } from '$lib/utils/functions/translations';
  import { currentOrg } from '$lib/utils/store/org';

  import { learningStatsApi } from '../api/learning-stats.svelte';
  import type { Leaderboard } from '../utils/types';
  import LeaderboardList from './leaderboard-list.svelte';
  import LearningActivityRecord from './learning-activity-record.svelte';

  const HOME_LEADERBOARD_LIMIT = 5;

  let loadedOrganization = $state('');
  let leaderboard = $state<Leaderboard | null>(null);
  let isLeaderboardLoading = $state(true);

  async function loadWeeklyLeaderboard() {
    isLeaderboardLoading = true;
    leaderboard = await learningStatsApi.loadLeaderboard('week', HOME_LEADERBOARD_LIMIT);
    isLeaderboardLoading = false;
  }

  $effect(() => {
    const organizationId = $currentOrg.id;
    if (!organizationId || loadedOrganization === organizationId) return;

    loadedOrganization = organizationId;
    untrack(() => void loadWeeklyLeaderboard());
  });
</script>

<div class="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
  <SectionCard title={$t('learning_stats.activity.title')} description={$t('learning_stats.activity.description')}>
    <LearningActivityRecord />
  </SectionCard>

  <SectionCard
    title={$t('learning_stats.leaderboard.card_title')}
    description={$t('learning_stats.leaderboard.card_description')}
    bodyClass="px-2! pb-3!"
  >
    {#snippet action()}<TrophyIcon class="size-[18px] text-amber-500" />{/snippet}
    {#if isLeaderboardLoading}
      <div class="space-y-2 px-3">
        {#each [0, 1, 2, 3, 4] as index (index)}<Skeleton class="h-11 w-full rounded-lg" />{/each}
      </div>
    {:else if !leaderboard}
      <p class="ui:text-muted-foreground px-3 py-4 text-sm">{$t('learning_stats.leaderboard.load_error')}</p>
    {:else if leaderboard.entries.length}
      <LeaderboardList entries={leaderboard.entries} viewer={leaderboard.viewer} compact />
    {:else}
      <Empty
        class="py-5! md:p-6!"
        title={$t('learning_stats.leaderboard.empty_title')}
        description={$t('learning_stats.leaderboard.empty_description')}
        icon={TrophyIcon}
      />
    {/if}
    <Button variant="outline" size="sm" class="mx-3 mt-3" href="/lms/leaderboard"
      >{$t('learning_stats.leaderboard.view_all')}<ArrowRightIcon class="size-3.5" /></Button
    >
  </SectionCard>
</div>
