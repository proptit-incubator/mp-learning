<script lang="ts">
  import { untrack } from 'svelte';
  import { Button } from '@cio/ui/base/button';
  import * as Select from '@cio/ui/base/select';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import * as ToggleGroup from '@cio/ui/base/toggle-group';
  import { Empty } from '@cio/ui/custom/empty';
  import * as UnderlineTabs from '@cio/ui/custom/underline-tabs';
  import { LEARNING_LEADERBOARD_PERIODS } from '@cio/utils/functions/learning-leaderboard';
  import { OFFICE_DEFAULT_REWARD_RULES } from '@cio/utils/functions/office-rewards';
  import Building2Icon from '@lucide/svelte/icons/building-2';
  import CrownIcon from '@lucide/svelte/icons/crown';
  import TrophyIcon from '@lucide/svelte/icons/trophy';
  import UserIcon from '@lucide/svelte/icons/user';
  import SectionCard from '$features/ui/section-card.svelte';
  import { t } from '$lib/utils/functions/translations';
  import { currentOrg } from '$lib/utils/store/org';

  import { learningStatsApi } from '../api/learning-stats.svelte';
  import DepartmentLeaderboardList from '../components/department-leaderboard-list.svelte';
  import DepartmentLeaderboardPodium from '../components/department-leaderboard-podium.svelte';
  import LeaderboardList from '../components/leaderboard-list.svelte';
  import LeaderboardPodium from '../components/leaderboard-podium.svelte';
  import { leaderboardMedal, type LeaderboardMedal } from '../utils/leaderboard-utils';
  import type { DepartmentLeaderboard, Leaderboard, LeaderboardPeriod } from '../utils/types';

  type LeaderboardView = 'people' | 'departments';

  const PAGE_LIMIT = 50;
  const PODIUM_SIZE = 3;
  const VIEWS: { value: LeaderboardView; key: string; icon: typeof UserIcon }[] = [
    { value: 'people', key: 'learning_stats.departments.view_people', icon: UserIcon },
    { value: 'departments', key: 'learning_stats.departments.view_departments', icon: Building2Icon }
  ];
  const REWARD_XP = OFFICE_DEFAULT_REWARD_RULES.xp;
  const XP_RULES = [
    { key: 'learning_stats.leaderboard.rules.lesson', xp: REWARD_XP.LESSON_COMPLETED },
    { key: 'learning_stats.leaderboard.rules.exercise', xp: REWARD_XP.EXERCISE_PASSED },
    { key: 'learning_stats.leaderboard.rules.exercise_high', xp: REWARD_XP.EXERCISE_HIGH_SCORE },
    { key: 'learning_stats.leaderboard.rules.course', xp: REWARD_XP.COURSE_COMPLETED },
    { key: 'learning_stats.leaderboard.rules.live', xp: REWARD_XP.LIVE_ATTENDED },
    { key: 'learning_stats.leaderboard.rules.review', xp: REWARD_XP.REVIEW_COMPLETED },
    { key: 'learning_stats.leaderboard.rules.practice', xp: REWARD_XP.PRACTICE_COMPLETED },
    { key: 'learning_stats.leaderboard.rules.practice_passed', xp: REWARD_XP.PRACTICE_PASSED },
    { key: 'learning_stats.leaderboard.rules.practice_hard', xp: REWARD_XP.PRACTICE_HARD_PASSED },
    { key: 'learning_stats.leaderboard.rules.mission', xp: REWARD_XP.MISSION_COMPLETED },
    { key: 'learning_stats.leaderboard.rules.daily_plan', xp: REWARD_XP.DAILY_PLAN_COMPLETED }
  ];
  const MEDAL_TEXT: Record<LeaderboardMedal, string> = {
    gold: 'text-amber-600 dark:text-amber-400',
    silver: 'text-slate-500 dark:text-slate-300',
    bronze: 'text-orange-700 dark:text-orange-400',
    none: ''
  };
  const PRACTICE_DAILY_CAP = OFFICE_DEFAULT_REWARD_RULES.practiceDailyCap;
  const COIN_PERCENT = Math.round(OFFICE_DEFAULT_REWARD_RULES.coinRate * 100);

  let view = $state<LeaderboardView>('people');
  let period = $state<LeaderboardPeriod>('week');
  let departmentId = $state('');
  let leaderboard = $state<Leaderboard | null>(null);
  let isLoading = $state(true);
  let loadedKey = $state('');
  let departmentLeaderboard = $state<DepartmentLeaderboard | null>(null);
  let isDepartmentLoading = $state(true);
  let loadedDepartmentKey = $state('');

  const entries = $derived(leaderboard?.entries ?? []);
  const viewer = $derived(leaderboard?.viewer ?? null);
  const listedViewer = $derived(viewer && viewer.rank > PODIUM_SIZE ? viewer : null);
  const departmentEntries = $derived(departmentLeaderboard?.entries ?? []);
  const departmentOptions = $derived(
    [...departmentEntries].sort((first, second) => first.name.localeCompare(second.name, 'vi'))
  );
  const departmentLabel = $derived(
    departmentOptions.find((option) => option.departmentId === departmentId)?.name ??
      $t('learning_stats.departments.all')
  );
  const viewerDepartment = $derived(departmentEntries.find((entry) => entry.isViewerDepartment) ?? null);
  const isRankLoading = $derived(view === 'people' ? isLoading : isDepartmentLoading);
  const viewerAhead = $derived(viewer ? (entries.find((entry) => entry.rank === viewer.rank - 1) ?? null) : null);
  const viewerDepartmentAhead = $derived(
    viewerDepartment ? (departmentEntries.find((entry) => entry.rank === viewerDepartment.rank - 1) ?? null) : null
  );

  async function load(nextPeriod: LeaderboardPeriod, nextDepartmentId: string) {
    isLoading = true;
    const response = await learningStatsApi.loadLeaderboard(nextPeriod, PAGE_LIMIT, nextDepartmentId || null);
    if (nextPeriod !== period || nextDepartmentId !== departmentId) return;

    leaderboard = response;
    isLoading = false;
  }

  async function loadDepartments(nextPeriod: LeaderboardPeriod) {
    isDepartmentLoading = true;
    const response = await learningStatsApi.loadDepartmentLeaderboard(nextPeriod);
    if (nextPeriod !== period) return;

    departmentLeaderboard = response;
    isDepartmentLoading = false;
  }

  function changeView(value: string) {
    if (value === 'people' || value === 'departments') view = value;
  }

  $effect(() => {
    const key = `${$currentOrg.id}:${period}:${departmentId}`;
    if (!$currentOrg.id || loadedKey === key) return;

    loadedKey = key;
    untrack(() => void load(period, departmentId));
  });

  $effect(() => {
    const key = `${$currentOrg.id}:${period}`;
    if (!$currentOrg.id || loadedDepartmentKey === key) return;

    loadedDepartmentKey = key;
    untrack(() => void loadDepartments(period));
  });
</script>

{#snippet rankSummary(rank: number, xp: number, meta: string, ahead: { name: string; xp: number } | null)}
  <div class="flex items-end justify-between gap-3">
    <p class={['text-4xl leading-none font-bold tracking-tight tabular-nums', MEDAL_TEXT[leaderboardMedal(rank)]]}>
      #{rank}
    </p>
    <p class="min-w-0 text-right">
      <span class="block text-lg leading-tight font-semibold tabular-nums"
        >{$t('learning_stats.leaderboard.xp', { count: xp.toLocaleString() })}</span
      >
      <span class="ui:text-muted-foreground block truncate text-xs">{meta}</span>
    </p>
  </div>
  {#if rank === 1}
    <p class="mt-4 flex items-center gap-1.5 text-sm font-medium text-amber-700 dark:text-amber-300">
      <CrownIcon class="size-4" />{$t('learning_stats.leaderboard.leading')}
    </p>
  {:else if ahead}
    {@const needed = ahead.xp - xp + 1}
    <div class="mt-4 space-y-2">
      <div class="ui:bg-muted h-1.5 overflow-hidden rounded-full" aria-hidden="true">
        <div class="ui:bg-primary h-full rounded-full" style:width="{Math.round((xp / (ahead.xp + 1)) * 100)}%"></div>
      </div>
      <p class="ui:text-muted-foreground text-xs leading-relaxed">
        {$t('learning_stats.leaderboard.next_rank', { xp: needed.toLocaleString(), name: ahead.name })}
      </p>
    </div>
  {/if}
{/snippet}

{#snippet boardSkeleton(rows: number)}
  <Skeleton class="h-64 w-full rounded-2xl sm:h-80" />
  <div class="space-y-2">
    {#each Array.from({ length: rows }, (_, index) => index) as index (index)}<Skeleton
        class="h-14 w-full rounded-lg"
      />{/each}
  </div>
{/snippet}

<div class="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
  <div class="flex min-w-0 flex-col gap-4">
    <div class="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <UnderlineTabs.Root
        value={period}
        onValueChange={(value) => (period = value as LeaderboardPeriod)}
        aria-label={$t('learning_stats.leaderboard.title')}
      >
        <UnderlineTabs.List>
          {#each LEARNING_LEADERBOARD_PERIODS as option (option)}
            <UnderlineTabs.Trigger value={option}
              >{$t(`learning_stats.leaderboard.periods.${option}`)}</UnderlineTabs.Trigger
            >
          {/each}
        </UnderlineTabs.List>
      </UnderlineTabs.Root>
      <div class="flex flex-wrap items-center gap-2">
        {#if view === 'people' && departmentOptions.length}
          <Select.Root type="single" value={departmentId} onValueChange={(value) => (departmentId = value ?? '')}>
            <Select.Trigger size="sm" class="w-48" aria-label={$t('learning_stats.departments.filter_label')}
              ><span class="truncate">{departmentLabel}</span></Select.Trigger
            >
            <Select.Content>
              <Select.Item value="">{$t('learning_stats.departments.all')}</Select.Item>
              {#each departmentOptions as option (option.departmentId)}
                <Select.Item value={option.departmentId}>{option.name}</Select.Item>
              {/each}
            </Select.Content>
          </Select.Root>
        {/if}
        <ToggleGroup.Root
          type="single"
          variant="outline"
          size="sm"
          value={view}
          onValueChange={changeView}
          aria-label={$t('learning_stats.departments.view_label')}
        >
          {#each VIEWS as option (option.value)}
            <ToggleGroup.Item value={option.value} class="gap-1.5 px-3"
              ><option.icon class="size-4" />{$t(option.key)}</ToggleGroup.Item
            >
          {/each}
        </ToggleGroup.Root>
      </div>
    </div>

    {#if view === 'people'}
      {#if isLoading}
        {@render boardSkeleton(5)}
      {:else if !leaderboard}
        <div
          role="alert"
          class="ui:bg-danger-soft ui:text-danger-foreground flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
        >
          <p class="text-sm">{$t('learning_stats.leaderboard.load_error')}</p>
          <Button variant="outline" size="sm" onclick={() => load(period, departmentId)}
            >{$t('learning_stats.activity.retry')}</Button
          >
        </div>
      {:else if !entries.length}
        <Empty
          class="ui:bg-card rounded-xl border"
          title={$t('learning_stats.leaderboard.empty_title')}
          description={$t('learning_stats.leaderboard.empty_description')}
          icon={TrophyIcon}
        />
      {:else}
        <LeaderboardPodium {entries} />
        {#if entries.length > PODIUM_SIZE || listedViewer}
          <div class="ui:bg-card ui:shadow-card rounded-xl border p-2">
            <LeaderboardList entries={entries.slice(PODIUM_SIZE)} viewer={listedViewer} />
          </div>
        {/if}
      {/if}
    {:else if isDepartmentLoading}
      {@render boardSkeleton(3)}
    {:else if !departmentLeaderboard}
      <div
        role="alert"
        class="ui:bg-danger-soft ui:text-danger-foreground flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
      >
        <p class="text-sm">{$t('learning_stats.departments.load_error')}</p>
        <Button variant="outline" size="sm" onclick={() => loadDepartments(period)}
          >{$t('learning_stats.activity.retry')}</Button
        >
      </div>
    {:else if !departmentEntries.length}
      <Empty
        class="ui:bg-card rounded-xl border"
        title={$t('learning_stats.departments.empty_title')}
        description={$t('learning_stats.departments.empty_description')}
        icon={Building2Icon}
      />
    {:else}
      <DepartmentLeaderboardPodium entries={departmentEntries} />
      <div class="ui:bg-card ui:shadow-card rounded-xl border p-2">
        <DepartmentLeaderboardList entries={departmentEntries} />
      </div>
    {/if}
  </div>

  <aside class="flex min-w-0 flex-col gap-5">
    <SectionCard
      title={$t(
        view === 'people' ? 'learning_stats.leaderboard.your_rank' : 'learning_stats.departments.your_department'
      )}
    >
      {#if isRankLoading}
        <Skeleton class="h-16 w-full rounded-lg" />
      {:else if view === 'departments'}
        {#if viewerDepartment}
          {@render rankSummary(
            viewerDepartment.rank,
            viewerDepartment.xp,
            `${viewerDepartment.name} · ${$t('learning_stats.departments.ranked_members', {
              ranked: viewerDepartment.rankedMembers,
              total: viewerDepartment.memberCount
            })}`,
            viewerDepartmentAhead
          )}
        {:else}
          <p class="ui:text-muted-foreground text-sm">{$t('learning_stats.departments.no_department')}</p>
        {/if}
      {:else if viewer}
        {@render rankSummary(
          viewer.rank,
          viewer.xp,
          $t(`learning_stats.leaderboard.periods.${period}`),
          viewerAhead && { name: viewerAhead.fullname, xp: viewerAhead.xp }
        )}
      {:else}
        <p class="ui:text-muted-foreground text-sm">
          {$t(
            departmentId
              ? 'learning_stats.departments.not_ranked_in_department'
              : 'learning_stats.leaderboard.not_ranked'
          )}
        </p>
      {/if}
    </SectionCard>
    <SectionCard
      title={$t('learning_stats.leaderboard.how_title')}
      description={$t('learning_stats.leaderboard.how_description', { coinPercent: COIN_PERCENT })}
    >
      <ul class="-my-1 divide-y">
        {#each XP_RULES as rule (rule.key)}
          <li class="flex items-start gap-3 py-2.5 text-[13px] leading-snug">
            <span
              class="w-[4.5rem] shrink-0 rounded-md bg-amber-500/10 py-0.5 text-center text-xs font-semibold text-amber-700 tabular-nums dark:text-amber-300"
              >{$t('learning_stats.leaderboard.rule_xp', { count: rule.xp })}</span
            >
            <span class="min-w-0 flex-1">{$t(rule.key, { cap: PRACTICE_DAILY_CAP })}</span>
          </li>
        {/each}
      </ul>
    </SectionCard>
  </aside>
</div>
