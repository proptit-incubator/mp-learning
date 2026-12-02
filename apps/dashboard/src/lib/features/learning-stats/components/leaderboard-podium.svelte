<script lang="ts">
  import * as Avatar from '@cio/ui/base/avatar';
  import { t } from '$lib/utils/functions/translations';

  import { leaderboardInitials } from '../utils/leaderboard-utils';
  import type { LeaderboardEntry } from '../utils/types';
  import PodiumPlace from './podium-place.svelte';
  import PodiumStage from './podium-stage.svelte';

  interface Props {
    entries: LeaderboardEntry[];
  }

  let { entries }: Props = $props();

  const PODIUM_RANKS = [1, 2, 3];
</script>

<PodiumStage label={$t('learning_stats.leaderboard.title')}>
  {#each PODIUM_RANKS as rank, index (rank)}
    {@const entry = entries[index]}
    {#if entry}
      <PodiumPlace
        rank={entry.rank}
        xp={entry.xp}
        badge={entry.isViewer ? $t('learning_stats.leaderboard.you') : undefined}
      >
        {#snippet media()}
          <Avatar.Root class="size-full">
            {#if entry.avatarUrl}<Avatar.Image src={entry.avatarUrl} alt={entry.fullname} />{/if}
            <Avatar.Fallback class="text-sm font-semibold">{leaderboardInitials(entry.fullname)}</Avatar.Fallback>
          </Avatar.Root>
        {/snippet}
        <p class="line-clamp-2 text-sm leading-snug font-semibold break-words">{entry.fullname}</p>
        {#if entry.department}<p class="ui:text-muted-foreground truncate text-xs">{entry.department}</p>{/if}
      </PodiumPlace>
    {:else}
      <PodiumPlace {rank} xp={null} />
    {/if}
  {/each}
</PodiumStage>
