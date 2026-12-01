<script lang="ts">
  import Building2Icon from '@lucide/svelte/icons/building-2';
  import { t } from '$lib/utils/functions/translations';

  import type { DepartmentLeaderboardEntry } from '../utils/types';
  import PodiumPlace from './podium-place.svelte';

  interface Props {
    entries: DepartmentLeaderboardEntry[];
  }

  let { entries }: Props = $props();
</script>

<ol class="grid items-end gap-3 sm:grid-cols-3" aria-label={$t('learning_stats.departments.title')}>
  {#each entries.slice(0, 3) as entry (entry.departmentId)}
    <PodiumPlace rank={entry.rank} isHighlighted={entry.isViewerDepartment}>
      <span
        class="ui:bg-info-soft ui:text-info-foreground grid place-items-center rounded-2xl {entry.rank === 1
          ? 'size-16'
          : 'size-14'}"
        aria-hidden="true"><Building2Icon class="custom size-7" /></span
      >
      <div class="max-w-full min-w-0">
        <p class="truncate text-sm font-semibold">
          {entry.name}{#if entry.isViewerDepartment}{` · ${$t('learning_stats.departments.yours')}`}{/if}
        </p>
        <p class="ui:text-muted-foreground truncate text-xs">
          {$t('learning_stats.departments.ranked_members', {
            ranked: entry.rankedMembers,
            total: entry.memberCount
          })}
        </p>
      </div>
      <p class="text-xl font-semibold tabular-nums">
        {$t('learning_stats.leaderboard.xp', { count: entry.xp.toLocaleString() })}
      </p>
    </PodiumPlace>
  {/each}
</ol>
