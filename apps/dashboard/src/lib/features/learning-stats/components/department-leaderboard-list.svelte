<script lang="ts">
  import { cn } from '@cio/ui/tools';
  import CrownIcon from '@lucide/svelte/icons/crown';
  import { t } from '$lib/utils/functions/translations';

  import type { DepartmentLeaderboardEntry } from '../utils/types';
  import RankBadge from './rank-badge.svelte';

  interface Props {
    entries: DepartmentLeaderboardEntry[];
    compact?: boolean;
    class?: string;
  }

  let { entries, compact = false, class: className = '' }: Props = $props();
</script>

<ol class={cn('flex flex-col gap-1', className)}>
  {#each entries as entry (entry.departmentId)}
    <li
      class={cn('department-row flex items-center gap-3 rounded-lg', compact ? 'px-2 py-2' : 'px-3 py-2.5')}
      data-viewer={entry.isViewerDepartment}
      aria-current={entry.isViewerDepartment ? 'true' : undefined}
    >
      <RankBadge rank={entry.rank} />
      <span class="min-w-0 flex-1">
        <span class="flex items-center gap-1.5">
          <span class="truncate text-sm font-medium">{entry.name}</span>
          {#if entry.isViewerDepartment}<span
              class="ui:bg-primary ui:text-primary-foreground shrink-0 rounded-full px-1.5 py-px text-[10px] font-semibold"
              >{$t('learning_stats.departments.yours')}</span
            >{/if}
        </span>
        <span class="ui:text-muted-foreground block truncate text-xs"
          >{$t('learning_stats.departments.ranked_members', {
            ranked: entry.rankedMembers,
            total: entry.memberCount
          })}</span
        >
        {#if entry.topMember && !compact}
          <span class="ui:text-muted-foreground mt-0.5 flex items-center gap-1 truncate text-xs"
            ><CrownIcon class="size-3.5 shrink-0 text-amber-500" />{$t('learning_stats.departments.top_member', {
              name: entry.topMember.fullname,
              xp: entry.topMember.xp.toLocaleString()
            })}</span
          >
        {/if}
      </span>
      <span class="shrink-0 text-right">
        <span class="block text-sm font-semibold tabular-nums">{entry.xp.toLocaleString()}</span>
        <span class="ui:text-muted-foreground block text-[10px]">{$t('learning_stats.leaderboard.xp_label')}</span>
      </span>
    </li>
  {/each}
</ol>

<style>
  .department-row[data-viewer='true'] {
    background: color-mix(in oklab, var(--primary) 8%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--primary) 30%, transparent);
  }
</style>
