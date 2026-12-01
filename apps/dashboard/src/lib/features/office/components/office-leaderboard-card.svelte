<script lang="ts">
  import TrophyIcon from '@lucide/svelte/icons/trophy';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';

  import LeaderboardList from '$features/learning-stats/components/leaderboard-list.svelte';
  import { t } from '$lib/utils/functions/translations';

  import type { OfficeLeaderboard } from '../store/leaderboard.svelte';

  interface Props {
    leaderboard: OfficeLeaderboard;
    onOpen: () => void;
  }

  let { leaderboard, onOpen }: Props = $props();
</script>

<section
  class="ui:border-border ui:bg-card rounded-2xl border p-3"
  aria-labelledby="office-leaderboard-card-title"
  data-testid="office-leaderboard-card"
>
  <div class="flex items-center justify-between gap-2">
    <h2 id="office-leaderboard-card-title" class="ui:text-foreground flex items-center gap-2 text-sm font-semibold">
      <span
        class="flex size-7 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-amber-600 text-amber-950"
        aria-hidden="true"
      >
        <TrophyIcon class="custom size-4" />
      </span>
      {$t('office.leaderboard.weekly_title')}
    </h2>
    <Button size="sm" variant="ghost" testId="office-leaderboard-card-open" onclick={onOpen}>
      {$t('office.leaderboard.view_all')}
    </Button>
  </div>

  <div class="mt-2">
    {#if leaderboard.weekly}
      {#if leaderboard.top.length}
        <LeaderboardList entries={leaderboard.top} viewer={leaderboard.weekly.viewer} compact showStreak={false} />
      {:else}
        <p class="ui:text-muted-foreground py-3 text-center text-sm">{$t('office.leaderboard.board_empty')}</p>
      {/if}
    {:else if leaderboard.hasWeeklyFailed}
      <div class="flex flex-col items-center gap-2 py-3 text-center" role="alert">
        <p class="ui:text-muted-foreground text-sm">{$t('office.leaderboard.board_failed')}</p>
        <Button size="sm" variant="outline" onclick={() => void leaderboard.load('people', 'week')}>
          {$t('office.common.retry')}
        </Button>
      </div>
    {:else}
      <div class="space-y-2" role="status" aria-busy="true">
        {#each [0, 1, 2] as index (index)}
          <Skeleton class="h-10 rounded-xl" />
        {/each}
        <span class="sr-only">{$t('office.leaderboard.board_loading')}</span>
      </div>
    {/if}
  </div>
</section>
