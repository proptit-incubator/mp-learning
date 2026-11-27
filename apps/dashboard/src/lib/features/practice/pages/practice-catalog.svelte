<script lang="ts">
  import { page } from '$app/state';
  import * as Alert from '@cio/ui/base/alert';
  import { Button } from '@cio/ui/base/button';
  import * as Select from '@cio/ui/base/select';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import PhoneCallIcon from '@lucide/svelte/icons/phone-call';
  import MessageSquareQuoteIcon from '@lucide/svelte/icons/message-square-quote';

  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { practiceApi } from '$features/practice/api/practice.svelte';
  import { PracticeHistoryCard, ScenarioCard } from '$features/practice/components';
  import MySkillsCard from '$features/practice/components/my-skills-card.svelte';
  import NextPracticeCard from '$features/practice/components/next-practice-card.svelte';
  import { skillLevelKey } from '$features/skills/utils/skill-levels';
  import type {
    PracticeDifficultyFilter,
    PracticeHomeAssignment,
    PracticeHomeRecommendation,
    PracticeHomeScenario,
    PracticeStatusFilter
  } from '$features/practice/utils/types';

  const DIFFICULTY_FILTERS: Array<{ value: PracticeDifficultyFilter; labelKey: string }> = [
    { value: 'ALL', labelKey: 'practice.difficulty.all' },
    { value: 'EASY', labelKey: 'practice.difficulty.easy' },
    { value: 'MEDIUM', labelKey: 'practice.difficulty.medium' },
    { value: 'HARD', labelKey: 'practice.difficulty.hard' }
  ];
  const STATUS_FILTERS: Array<{ value: PracticeStatusFilter; labelKey: string }> = [
    { value: 'ALL', labelKey: 'practice.status.all' },
    { value: 'TODO', labelKey: 'practice.status.todo' },
    { value: 'PASSED', labelKey: 'practice.status.passed' }
  ];

  interface UpNextItem {
    scenario: PracticeHomeScenario;
    assigned: boolean;
    reason: string;
    note: string;
  }

  let difficultyFilter = $state<PracticeDifficultyFilter>('ALL');
  let statusFilter = $state<PracticeStatusFilter>('ALL');
  let skillFilter = $state('');
  const linkedSkill = $derived(page.url.searchParams.get('skill')?.toLowerCase() ?? '');
  $effect(() => {
    skillFilter = linkedSkill;
  });
  let loadedOrgId = '';

  $effect(() => {
    const organizationId = $currentOrg.id;
    if (!organizationId || organizationId === loadedOrgId) return;

    loadedOrgId = organizationId;
    void practiceApi.loadCatalog();
  });

  const home = $derived(practiceApi.home);
  const scenarios = $derived(home?.scenarios ?? []);
  const scenarioById = $derived(new Map(scenarios.map((scenario) => [scenario.id, scenario])));
  const skillOptions = $derived.by(() => {
    const names = new Map<string, string>();
    for (const scenario of scenarios) {
      for (const skill of scenario.skills) names.set(skill.id, skill.name);
    }

    return [...names].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  });
  const visibleScenarios = $derived(
    scenarios.filter(
      (scenario) =>
        (difficultyFilter === 'ALL' || scenario.difficulty === difficultyFilter) &&
        (statusFilter === 'ALL' || (statusFilter === 'PASSED') === scenario.passed) &&
        (!skillFilter || scenario.skills.some((skill) => skill.id === skillFilter))
    )
  );
  const aiUnavailable = $derived(practiceApi.capabilities?.aiAvailable === false);
  const statusCounts = $derived({
    ALL: scenarios.length,
    TODO: scenarios.filter((scenario) => !scenario.passed).length,
    PASSED: scenarios.filter((scenario) => scenario.passed).length
  });
  const upNext = $derived.by(() => {
    const items: UpNextItem[] = [];
    for (const assignment of home?.assignments ?? []) {
      const scenario = scenarioById.get(assignment.scenarioId);
      if (scenario)
        items.push({ scenario, assigned: true, reason: assignmentReason(assignment), note: assignment.note });
    }
    for (const recommendation of home?.recommendations ?? []) {
      const scenario = scenarioById.get(recommendation.scenarioId);
      if (scenario) items.push({ scenario, assigned: false, reason: recommendationReason(recommendation), note: '' });
    }

    return items;
  });
  const nextUp = $derived(upNext[0] ?? null);
  const queue = $derived(upNext.slice(1));

  function scenarioHref(scenarioId: string) {
    return `/lms/practice/${scenarioId}`;
  }

  function reviewHref(callId: string) {
    return `/lms/practice/calls/${callId}`;
  }

  function assignmentReason(assignment: PracticeHomeAssignment): string {
    const by = assignment.assignedByName ?? $t('practice.assigned.someone');
    if (!assignment.dueDate) return $t('practice.assigned.by', { name: by });

    const [year, month, day] = assignment.dueDate.split('-');

    return $t('practice.assigned.by_due', { name: by, date: `${day}/${month}/${year}` });
  }

  function recommendationReason(recommendation: PracticeHomeRecommendation): string {
    const level = recommendation.level === null ? $t('skills.levels.none') : $t(skillLevelKey(recommendation.level));

    return $t('practice.recommended.reason', {
      skill: recommendation.skillName,
      level,
      target: $t(skillLevelKey(recommendation.targetLevel))
    });
  }
</script>

<div class="grid w-full gap-6 pt-2 pb-10 xl:grid-cols-[minmax(0,1fr)_340px]">
  <div class="flex min-w-0 flex-col gap-6">
    <header>
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <h1 class="text-xl font-semibold">{$t('practice.catalog.title')}</h1>
          <p class="ui:text-muted-foreground mt-1 text-sm">{$t('practice.catalog.subtitle')}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          {#if home?.learningPilot}
            <Button href="/lms/coach" size="sm" class="min-h-11">{$t('learning_coach.title')}</Button>
          {/if}
          <Button
            href="/lms/practice/coaching-feedback"
            variant="outline"
            size="sm"
            class="min-h-11"
            testId="practice-coaching-feedback"
          >
            <MessageSquareQuoteIcon aria-hidden="true" />
            {$t('practice.coaching_feedback.title')}
          </Button>
        </div>
      </div>
      {#if aiUnavailable}
        <Alert.Root variant="warning" class="mt-4">
          <Alert.Description>{$t('practice.not_configured')}</Alert.Description>
        </Alert.Root>
      {/if}
    </header>

    {#if nextUp}
      <NextPracticeCard
        scenario={nextUp.scenario}
        href={scenarioHref(nextUp.scenario.id)}
        eyebrow={$t(nextUp.assigned ? 'practice.assigned.title' : 'practice.recommended.title')}
        reason={nextUp.reason}
        note={nextUp.note}
      />
    {:else if home && home.scenarios.length > 0 && home.skills.length > 0}
      <p class="rounded-2xl border border-dashed px-5 py-4 text-sm" data-testid="practice-all-met">
        {$t('practice.next.all_met')}
      </p>
    {/if}

    {#if queue.length}
      <section data-testid="practice-queue">
        <h2 class="mb-2 text-sm font-semibold">{$t('practice.next.queue_title')}</h2>
        <div class="flex flex-col gap-2">
          {#each queue as item (item.scenario.id)}
            <ScenarioCard
              scenario={item.scenario}
              href={scenarioHref(item.scenario.id)}
              reason={item.reason}
              note={item.note}
              highlighted={item.assigned}
            />
          {/each}
        </div>
      </section>
    {/if}

    <section class="ui:bg-card rounded-2xl border p-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-sm font-semibold">
          {$t('practice.catalog.all_title')}
          <span class="ui:text-muted-foreground font-normal">· {visibleScenarios.length}</span>
        </h2>
        <div class="flex flex-wrap items-center gap-2">
          {#if skillOptions.length}
            <Select.Root type="single" bind:value={skillFilter}>
              <Select.Trigger class="h-8 w-56 text-xs" aria-label={$t('practice.catalog.skill_filter')}>
                {skillOptions.find((skill) => skill.id === skillFilter)?.name ?? $t('practice.catalog.all_skills')}
              </Select.Trigger>
              <Select.Content>
                <Select.Item value="">{$t('practice.catalog.all_skills')}</Select.Item>
                {#each skillOptions as skill (skill.id)}
                  <Select.Item value={skill.id}>{skill.name}</Select.Item>
                {/each}
              </Select.Content>
            </Select.Root>
          {/if}
          <Select.Root type="single" bind:value={difficultyFilter}>
            <Select.Trigger class="h-8 w-36 text-xs" aria-label={$t('practice.admin.table.difficulty')}>
              {$t(DIFFICULTY_FILTERS.find((filter) => filter.value === difficultyFilter)?.labelKey ?? '')}
            </Select.Trigger>
            <Select.Content>
              {#each DIFFICULTY_FILTERS as filter (filter.value)}
                <Select.Item value={filter.value}>{$t(filter.labelKey)}</Select.Item>
              {/each}
            </Select.Content>
          </Select.Root>
        </div>
      </div>

      <div class="mt-3 flex gap-1 border-b" role="tablist">
        {#each STATUS_FILTERS as filter (filter.value)}
          <button
            type="button"
            role="tab"
            aria-selected={statusFilter === filter.value}
            class="-mb-px border-b-2 px-3 py-2 text-sm {statusFilter === filter.value
              ? 'ui:border-primary ui:text-foreground font-medium'
              : 'ui:text-muted-foreground ui:hover:text-foreground border-transparent'}"
            onclick={() => (statusFilter = filter.value)}
          >
            {$t(filter.labelKey)}
            <span class="ui:text-muted-foreground ml-1 text-xs tabular-nums">{statusCounts[filter.value]}</span>
          </button>
        {/each}
      </div>

      <div class="mt-4 flex flex-col gap-2" data-testid="practice-catalog-results">
        {#if home === null}
          {#each [0, 1, 2] as index (index)}
            <Skeleton class="h-[76px] w-full rounded-xl" />
          {/each}
        {:else if scenarios.length === 0}
          <Empty
            title={$t('practice.catalog.empty_title')}
            description={$t('practice.catalog.empty_description')}
            icon={PhoneCallIcon}
          />
        {:else}
          {#each visibleScenarios as scenario (scenario.id)}
            <ScenarioCard {scenario} href={scenarioHref(scenario.id)} />
          {:else}
            <p class="ui:text-muted-foreground rounded-xl border border-dashed px-4 py-8 text-center text-sm">
              {$t('practice.catalog.empty_filtered')}
            </p>
          {/each}
        {/if}
      </div>
    </section>
  </div>

  <aside class="flex min-w-0 flex-col gap-6">
    <MySkillsCard {home} selectedSkillId={skillFilter} onSelect={(skillId) => (skillFilter = skillId)} />
    <PracticeHistoryCard calls={practiceApi.history} {reviewHref} />
  </aside>
</div>
