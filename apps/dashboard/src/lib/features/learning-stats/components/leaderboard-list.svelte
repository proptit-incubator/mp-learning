<script lang="ts">
  import * as Avatar from '@cio/ui/base/avatar';
  import { cn } from '@cio/ui/tools';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import FlameIcon from '@lucide/svelte/icons/flame';
  import PhoneCallIcon from '@lucide/svelte/icons/phone-call';
  import TargetIcon from '@lucide/svelte/icons/target';
  import { t } from '$lib/utils/functions/translations';

  import { leaderboardInitials } from '../utils/leaderboard-utils';
  import type { LeaderboardEntry } from '../utils/types';
  import RankBadge from './rank-badge.svelte';

  interface Props {
    entries: LeaderboardEntry[];
    viewer: LeaderboardEntry | null;
    compact?: boolean;
    showStreak?: boolean;
    class?: string;
  }

  let { entries, viewer, compact = false, showStreak = true, class: className = '' }: Props = $props();

  const pinnedViewer = $derived(
    viewer && !entries.some((entry) => entry.profileId === viewer.profileId) ? viewer : null
  );
</script>

{#snippet row(entry: LeaderboardEntry)}
  <li
    class={cn('leaderboard-row flex items-center gap-3 rounded-lg', compact ? 'px-2 py-2' : 'px-3 py-2.5')}
    data-viewer={entry.isViewer}
    aria-current={entry.isViewer ? 'true' : undefined}
  >
    <RankBadge rank={entry.rank} />
    <Avatar.Root class={compact ? 'size-8' : 'size-9'}>
      {#if entry.avatarUrl}<Avatar.Image src={entry.avatarUrl} alt={entry.fullname} />{/if}
      <Avatar.Fallback class="text-xs font-medium">{leaderboardInitials(entry.fullname)}</Avatar.Fallback>
    </Avatar.Root>
    <span class="min-w-0 flex-1">
      <span class="flex items-center gap-1.5">
        <span class="truncate text-sm font-medium">{entry.fullname}</span>
        {#if entry.isViewer}<span
            class="ui:bg-primary ui:text-primary-foreground shrink-0 rounded-full px-1.5 py-px text-[10px] font-semibold"
            >{$t('learning_stats.leaderboard.you')}</span
          >{/if}
      </span>
      {#if entry.department}<span class="ui:text-muted-foreground block truncate text-xs">{entry.department}</span>{/if}
      {#if !compact}
        <span class="ui:text-muted-foreground mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
          {#if entry.lessonsCompleted}<span class="inline-flex items-center gap-1"
              ><BookOpenIcon class="size-3.5" />{$t('learning_stats.leaderboard.lessons', {
                count: entry.lessonsCompleted
              })}</span
            >{/if}
          {#if entry.practiceCalls}<span class="inline-flex items-center gap-1"
              ><PhoneCallIcon class="size-3.5" />{$t('learning_stats.leaderboard.practice', {
                count: entry.practiceCalls
              })}</span
            >{/if}
          {#if entry.missionsCompleted}<span class="inline-flex items-center gap-1"
              ><TargetIcon class="size-3.5" />{$t('learning_stats.leaderboard.missions', {
                count: entry.missionsCompleted
              })}</span
            >{/if}
        </span>
      {/if}
    </span>
    {#if showStreak && entry.streak > 0}
      <span
        class="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-orange-600 tabular-nums dark:text-orange-400"
        title={$t('learning_stats.leaderboard.streak_days', { count: entry.streak })}
        aria-label={$t('learning_stats.leaderboard.streak_days', { count: entry.streak })}
        ><FlameIcon class="size-3.5" />{entry.streak}</span
      >
    {/if}
    <span class="shrink-0 text-right">
      <span class="block text-sm font-semibold tabular-nums">{entry.xp.toLocaleString()}</span>
      <span class="ui:text-muted-foreground block text-[10px]">{$t('learning_stats.leaderboard.xp_label')}</span>
    </span>
  </li>
{/snippet}

<ol class={cn('flex flex-col gap-1', className)}>
  {#each entries as entry (entry.profileId)}
    {@render row(entry)}
  {/each}
  {#if pinnedViewer}
    <li class="ui:text-muted-foreground px-3 text-center text-xs leading-none" aria-hidden="true">⋮</li>
    {@render row(pinnedViewer)}
  {/if}
</ol>

<style>
  .leaderboard-row[data-viewer='true'] {
    background: color-mix(in oklab, var(--primary) 8%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--primary) 30%, transparent);
  }
</style>
