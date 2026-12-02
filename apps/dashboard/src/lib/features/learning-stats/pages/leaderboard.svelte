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
  import BadgeCheckIcon from '@lucide/svelte/icons/badge-check';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import Building2Icon from '@lucide/svelte/icons/building-2';
  import CalendarCheckIcon from '@lucide/svelte/icons/calendar-check';
  import ClipboardCheckIcon from '@lucide/svelte/icons/clipboard-check';
  import GraduationCapIcon from '@lucide/svelte/icons/graduation-cap';
  import PhoneCallIcon from '@lucide/svelte/icons/phone-call';
  import TargetIcon from '@lucide/svelte/icons/target';
  import TrophyIcon from '@lucide/svelte/icons/trophy';
  import UserIcon from '@lucide/svelte/icons/user';
  import VideoIcon from '@lucide/svelte/icons/video';
  import ZapIcon from '@lucide/svelte/icons/zap';
  import SectionCard from '$features/ui/section-card.svelte';
  import { t } from '$lib/utils/functions/translations';
  import { currentOrg } from '$lib/utils/store/org';

  import { learningStatsApi } from '../api/learning-stats.svelte';
  import DepartmentLeaderboardList from '../components/department-leaderboard-list.svelte';
  import DepartmentLeaderboardPodium from '../components/department-leaderboard-podium.svelte';
  import LeaderboardList from '../components/leaderboard-list.svelte';
  import LeaderboardPodium from '../components/leaderboard-podium.svelte';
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
    { key: 'learning_stats.leaderboard.rules.lesson', xp: REWARD_XP.LESSON_COMPLETED, icon: BookOpenIcon },
    { key: 'learning_stats.leaderboard.rules.exercise', xp: REWARD_XP.EXERCISE_PASSED, icon: ClipboardCheckIcon },
    { key: 'learning_stats.leaderboard.rules.exercise_high', xp: REWARD_XP.EXERCISE_HIGH_SCORE, icon: BadgeCheckIcon },
    { key: 'learning_stats.leaderboard.rules.course', xp: REWARD_XP.COURSE_COMPLETED, icon: GraduationCapIcon },
    { key: 'learning_stats.leaderboard.rules.live', xp: REWARD_XP.LIVE_ATTENDED, icon: VideoIcon },
    { key: 'learning_stats.leaderboard.rules.practice', xp: REWARD_XP.PRACTICE_COMPLETED, icon: PhoneCallIcon },
    { key: 'learning_stats.leaderboard.rules.practice_passed', xp: REWARD_XP.PRACTICE_PASSED, icon: BadgeCheckIcon },
    { key: 'learning_stats.leaderboard.rules.practice_hard', xp: REWARD_XP.PRACTICE_HARD_PASSED, icon: ZapIcon },
    { key: 'learning_stats.leaderboard.rules.mission', xp: REWARD_XP.MISSION_COMPLETED, icon: TargetIcon },
    { key: 'learning_stats.leaderboard.rules.daily_plan', xp: REWARD_XP.DAILY_PLAN_COMPLETED, icon: CalendarCheckIcon }
  ];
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

<div class="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
  <div class="flex min-w-0 flex-col gap-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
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

    {#if view === 'people'}
      {#if departmentOptions.length}
        <Select.Root type="single" value={departmentId} onValueChange={(value) => (departmentId = value ?? '')}>
          <Select.Trigger class="w-full sm:w-64" aria-label={$t('learning_stats.departments.filter_label')}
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

      {#if isLoading}
        <div class="grid gap-3 sm:grid-cols-3">
          {#each [0, 1, 2] as index (index)}<Skeleton class="h-52 w-full rounded-2xl" />{/each}
        </div>
        <div class="space-y-2">
          {#each [0, 1, 2, 3, 4] as index (index)}<Skeleton class="h-14 w-full rounded-lg" />{/each}
        </div>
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
      <div class="grid gap-3 sm:grid-cols-3">
        {#each [0, 1, 2] as index (index)}<Skeleton class="h-52 w-full rounded-2xl" />{/each}
      </div>
      <div class="space-y-2">
        {#each [0, 1, 2] as index (index)}<Skeleton class="h-14 w-full rounded-lg" />{/each}
      </div>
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

  <aside class="flex flex-col gap-5">
    <SectionCard
      title={$t(
        view === 'people' ? 'learning_stats.leaderboard.your_rank' : 'learning_stats.departments.your_department'
      )}
    >
      {#if isRankLoading}
        <Skeleton class="h-12 w-full rounded-lg" />
      {:else if view === 'departments'}
        {#if viewerDepartment}
          <p class="flex items-baseline gap-2">
            <span class="text-3xl font-semibold tabular-nums">#{viewerDepartment.rank}</span>
            <span class="ui:text-muted-foreground truncate text-sm">{viewerDepartment.name}</span>
          </p>
          <p class="ui:text-muted-foreground mt-1 text-sm">
            {$t('learning_stats.leaderboard.xp', { count: viewerDepartment.xp.toLocaleString() })} · {$t(
              'learning_stats.departments.ranked_members',
              { ranked: viewerDepartment.rankedMembers, total: viewerDepartment.memberCount }
            )}
          </p>
        {:else}
          <p class="ui:text-muted-foreground text-sm">{$t('learning_stats.departments.no_department')}</p>
        {/if}
      {:else if viewer}
        <p class="flex items-baseline gap-2">
          <span class="text-3xl font-semibold tabular-nums">#{viewer.rank}</span>
          <span class="ui:text-muted-foreground text-sm"
            >{$t('learning_stats.leaderboard.xp', { count: viewer.xp.toLocaleString() })}</span
          >
        </p>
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
      <ul class="space-y-3">
        {#each XP_RULES as rule (rule.key)}
          <li class="flex items-start gap-3 text-sm">
            <span class="ui:bg-info-soft ui:text-info-foreground grid size-8 shrink-0 place-items-center rounded-lg"
              ><rule.icon class="custom size-4" /></span
            >
            <span class="flex-1 leading-relaxed">{$t(rule.key, { cap: PRACTICE_DAILY_CAP })}</span>
            <span class="shrink-0 font-semibold text-amber-600 tabular-nums dark:text-amber-400"
              >{$t('learning_stats.leaderboard.rule_xp', { count: rule.xp })}</span
            >
          </li>
        {/each}
      </ul>
    </SectionCard>
  </aside>
</div>
