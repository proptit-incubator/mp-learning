<script lang="ts">
  import { untrack } from 'svelte';
  import TrophyIcon from '@lucide/svelte/icons/trophy';
  import { Button } from '@cio/ui/base/button';
  import * as Sheet from '@cio/ui/base/sheet';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import * as Tabs from '@cio/ui/base/tabs';
  import { Empty } from '@cio/ui/custom/empty';
  import { LEARNING_LEADERBOARD_PERIODS } from '@cio/utils/functions/learning-leaderboard';

  import { learningStatsApi } from '$features/learning-stats/api/learning-stats.svelte';
  import DepartmentLeaderboardList from '$features/learning-stats/components/department-leaderboard-list.svelte';
  import LeaderboardList from '$features/learning-stats/components/leaderboard-list.svelte';
  import type { LeaderboardPeriod } from '$features/learning-stats/utils/types';
  import { t } from '$lib/utils/functions/translations';

  import type { OfficeLeaderboard, OfficeLeaderboardView } from '../store/leaderboard.svelte';

  interface Props {
    open: boolean;
    leaderboard: OfficeLeaderboard;
    view: OfficeLeaderboardView;
    onOpenChange: (open: boolean) => void;
    onViewChange: (view: OfficeLeaderboardView) => void;
    /** Called just before the person leaves for the full leaderboard page, so the page can bring them back. */
    onLeave?: () => void;
    showStreak?: boolean;
  }

  let { open, leaderboard, view, onOpenChange, onViewChange, onLeave, showStreak = true }: Props = $props();

  const VIEWS: OfficeLeaderboardView[] = ['people', 'departments'];

  let period = $state<LeaderboardPeriod>('week');

  const people = $derived(learningStatsApi.leaderboard?.period === period ? learningStatsApi.leaderboard : null);
  const departments = $derived(
    learningStatsApi.departmentLeaderboard?.period === period ? learningStatsApi.departmentLeaderboard : null
  );
  const hasLoaded = $derived(view === 'people' ? people !== null : departments !== null);
  const hasFailed = $derived(
    view === 'people' ? learningStatsApi.leaderboardFailed : learningStatsApi.departmentLeaderboardFailed
  );

  $effect(() => {
    if (!open) return;

    const selectedView = view;
    const selectedPeriod = period;
    untrack(() => void leaderboard.load(selectedView, selectedPeriod));
  });
</script>

{#snippet emptyState()}
  <Empty
    title={$t(view === 'people' ? 'office.leaderboard.empty_title' : 'office.leaderboard.departments_empty_title')}
    description={$t(
      view === 'people' ? 'office.leaderboard.empty_description' : 'office.leaderboard.departments_empty_description'
    )}
    icon={TrophyIcon}
  />
{/snippet}

<Sheet.Root {open} {onOpenChange}>
  <Sheet.Content side="right" class="flex w-full flex-col gap-0 p-0 sm:max-w-md" data-testid="office-leaderboard">
    <Sheet.Header class="ui:border-border border-b px-5 py-4">
      <div class="flex items-start gap-3 pr-8">
        <span
          class="flex size-10 flex-none items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-amber-600 text-amber-950 shadow-sm"
          aria-hidden="true"
        >
          <TrophyIcon class="custom size-5" />
        </span>
        <div class="min-w-0">
          <Sheet.Title>{$t('office.leaderboard.title')}</Sheet.Title>
          <Sheet.Description>{$t('office.leaderboard.description')}</Sheet.Description>
        </div>
      </div>
    </Sheet.Header>

    <Tabs.Root
      value={view}
      onValueChange={(value) => onViewChange(value as OfficeLeaderboardView)}
      class="flex min-h-0 flex-1 flex-col gap-0"
    >
      <div class="space-y-2 px-5 pt-4">
        <Tabs.List class="w-full" aria-label={$t('office.leaderboard.views_label')}>
          {#each VIEWS as option (option)}
            <Tabs.Trigger value={option} data-testid="office-leaderboard-view-{option}">
              {$t(`office.leaderboard.views.${option}`)}
            </Tabs.Trigger>
          {/each}
        </Tabs.List>
        <div class="flex flex-wrap gap-1.5" role="group" aria-label={$t('office.leaderboard.periods_label')}>
          {#each LEARNING_LEADERBOARD_PERIODS as option (option)}
            <button
              type="button"
              class="rounded-full px-3 py-1 text-sm font-medium transition-colors {period === option
                ? 'bg-[var(--brand-blue)] text-white'
                : 'ui:bg-muted ui:text-muted-foreground ui:hover:text-foreground'}"
              aria-pressed={period === option}
              data-testid="office-leaderboard-period-{option}"
              onclick={() => (period = option)}
            >
              {$t(`office.leaderboard.periods.${option}`)}
            </button>
          {/each}
        </div>
      </div>

      <Tabs.Content value={view} class="min-h-0 flex-1 overflow-y-auto px-5 py-4" data-testid="office-leaderboard-body">
        {#if view === 'people' && people}
          {#if people.entries.length}
            <LeaderboardList entries={people.entries} viewer={people.viewer} {showStreak} />
          {:else}
            {@render emptyState()}
          {/if}
        {:else if view === 'departments' && departments}
          {#if departments.entries.length}
            <DepartmentLeaderboardList entries={departments.entries} />
          {:else}
            {@render emptyState()}
          {/if}
        {:else if hasFailed && !hasLoaded}
          <div class="ui:bg-danger-soft ui:text-danger-foreground rounded-2xl p-4 text-center" role="alert">
            <p class="font-semibold">{$t('office.leaderboard.failed_title')}</p>
            <p class="mt-1 text-sm">{$t('office.leaderboard.failed_description')}</p>
            <Button class="mt-3" size="sm" variant="outline" onclick={() => void leaderboard.load(view, period)}>
              {$t('office.common.retry')}
            </Button>
          </div>
        {:else}
          <div class="space-y-2" role="status" aria-busy="true">
            {#each [0, 1, 2, 3, 4] as index (index)}
              <Skeleton class="h-14 rounded-2xl" />
            {/each}
            <span class="sr-only">{$t('office.leaderboard.board_loading')}</span>
          </div>
        {/if}
      </Tabs.Content>
    </Tabs.Root>

    <Sheet.Footer class="ui:border-border border-t px-5 py-3">
      <Button variant="outline" class="w-full" href="/lms/leaderboard" onclick={() => onLeave?.()}>
        {$t('office.leaderboard.view_full')}
      </Button>
    </Sheet.Footer>
  </Sheet.Content>
</Sheet.Root>
