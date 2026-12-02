<script lang="ts">
  import Building2Icon from '@lucide/svelte/icons/building-2';
  import { t } from '$lib/utils/functions/translations';

  import type { DepartmentLeaderboardEntry } from '../utils/types';
  import PodiumPlace from './podium-place.svelte';
  import PodiumStage from './podium-stage.svelte';

  interface Props {
    entries: DepartmentLeaderboardEntry[];
  }

  let { entries }: Props = $props();

  const PODIUM_RANKS = [1, 2, 3];
</script>

<PodiumStage label={$t('learning_stats.departments.title')}>
  {#each PODIUM_RANKS as rank, index (rank)}
    {@const entry = entries[index]}
    {#if entry}
      <PodiumPlace
        rank={entry.rank}
        xp={entry.xp}
        badge={entry.isViewerDepartment ? $t('learning_stats.departments.yours') : undefined}
      >
        {#snippet media()}
          <span class="ui:bg-info-soft ui:text-info-foreground grid size-full place-items-center"
            ><Building2Icon class="custom size-1/2" /></span
          >
        {/snippet}
        <p class="line-clamp-2 text-sm leading-snug font-semibold break-words">{entry.name}</p>
        <p class="ui:text-muted-foreground truncate text-xs">
          {$t('learning_stats.departments.ranked_members', {
            ranked: entry.rankedMembers,
            total: entry.memberCount
          })}
        </p>
      </PodiumPlace>
    {:else}
      <PodiumPlace {rank} xp={null} />
    {/if}
  {/each}
</PodiumStage>
