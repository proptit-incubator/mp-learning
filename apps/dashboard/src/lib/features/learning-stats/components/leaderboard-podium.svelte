<script lang="ts">
  import * as Avatar from '@cio/ui/base/avatar';
  import { t } from '$lib/utils/functions/translations';

  import { leaderboardInitials } from '../utils/leaderboard-utils';
  import type { LeaderboardEntry } from '../utils/types';
  import PodiumPlace from './podium-place.svelte';

  interface Props {
    entries: LeaderboardEntry[];
  }

  let { entries }: Props = $props();
</script>

<ol class="grid items-end gap-3 sm:grid-cols-3" aria-label={$t('learning_stats.leaderboard.title')}>
  {#each entries.slice(0, 3) as entry (entry.profileId)}
    <PodiumPlace rank={entry.rank} isHighlighted={entry.isViewer}>
      <Avatar.Root class={entry.rank === 1 ? 'size-16' : 'size-14'}>
        {#if entry.avatarUrl}<Avatar.Image src={entry.avatarUrl} alt={entry.fullname} />{/if}
        <Avatar.Fallback class="text-sm font-semibold">{leaderboardInitials(entry.fullname)}</Avatar.Fallback>
      </Avatar.Root>
      <div class="max-w-full min-w-0">
        <p class="truncate text-sm font-semibold">
          {entry.fullname}{#if entry.isViewer}{` · ${$t('learning_stats.leaderboard.you')}`}{/if}
        </p>
        {#if entry.department}<p class="ui:text-muted-foreground truncate text-xs">{entry.department}</p>{/if}
      </div>
      <p class="text-xl font-semibold tabular-nums">
        {$t('learning_stats.leaderboard.xp', { count: entry.xp.toLocaleString() })}
      </p>
    </PodiumPlace>
  {/each}
</ol>
