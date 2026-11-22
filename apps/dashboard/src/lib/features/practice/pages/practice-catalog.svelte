<script lang="ts">
  import * as Alert from '@cio/ui/base/alert';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import ClipboardCheckIcon from '@lucide/svelte/icons/clipboard-check';
  import PhoneCallIcon from '@lucide/svelte/icons/phone-call';
  import TargetIcon from '@lucide/svelte/icons/target';

  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { practiceApi } from '$features/practice/api/practice.svelte';
  import { PracticeHistoryCard, ScenarioCard } from '$features/practice/components';
  import MySkillsCard from '$features/practice/components/my-skills-card.svelte';
  import { skillLevelKey } from '$features/skills/utils/skill-levels';
  import type {
    PracticeDifficultyFilter,
    PracticeHomeAssignment,
    PracticeHomeRecommendation,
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

  let difficultyFilter = $state<PracticeDifficultyFilter>('ALL');
  let statusFilter = $state<PracticeStatusFilter>('ALL');
  let skillFilter = $state('');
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
      <h1 class="text-xl font-semibold">{$t('practice.catalog.title')}</h1>
      <p class="ui:text-muted-foreground mt-1 text-sm">{$t('practice.catalog.subtitle')}</p>
      {#if aiUnavailable}
        <Alert.Root variant="warning" class="mt-4">
          <Alert.Description>{$t('practice.not_configured')}</Alert.Description>
        </Alert.Root>
      {/if}
    </header>

    {#if home?.assignments.length}
      <section data-testid="practice-assigned">
        <h2 class="mb-2 flex items-center gap-2 text-sm font-semibold">
          <ClipboardCheckIcon class="ui:text-primary size-4" />{$t('practice.assigned.title')}
        </h2>
        <div class="flex flex-col gap-2">
          {#each home.assignments as assignment (assignment.id)}
            {@const scenario = scenarioById.get(assignment.scenarioId)}
            {#if scenario}
              <ScenarioCard
                {scenario}
                href={scenarioHref(scenario.id)}
                reason={assignmentReason(assignment)}
                note={assignment.note}
                highlighted
              />
            {/if}
          {/each}
        </div>
      </section>
    {/if}

    {#if home?.recommendations.length}
      <section data-testid="practice-recommended">
        <h2 class="mb-1 flex items-center gap-2 text-sm font-semibold">
          <TargetIcon class="ui:text-primary size-4" />{$t('practice.recommended.title')}
        </h2>
        <p class="ui:text-muted-foreground mb-2 text-xs">{$t('practice.recommended.subtitle')}</p>
        <div class="flex flex-col gap-2">
          {#each home.recommendations as recommendation (recommendation.scenarioId)}
            {@const scenario = scenarioById.get(recommendation.scenarioId)}
            {#if scenario}
              <ScenarioCard {scenario} href={scenarioHref(scenario.id)} reason={recommendationReason(recommendation)} />
            {/if}
          {/each}
        </div>
      </section>
    {/if}

    <section class="ui:bg-card rounded-2xl border p-5">
      <h2 class="text-sm font-semibold">{$t('practice.catalog.all_title')}</h2>

      <div class="mt-3 flex flex-wrap items-center gap-2">
        {#each DIFFICULTY_FILTERS as filter (filter.value)}
          <Button
            size="xs"
            class="rounded-full"
            variant={difficultyFilter === filter.value ? 'default' : 'outline'}
            onclick={() => (difficultyFilter = filter.value)}
          >
            {$t(filter.labelKey)}
          </Button>
        {/each}
        <span class="ui:bg-border mx-1 h-5 w-px"></span>
        {#each STATUS_FILTERS as filter (filter.value)}
          <Button
            size="xs"
            class="rounded-full"
            variant={statusFilter === filter.value ? 'default' : 'outline'}
            onclick={() => (statusFilter = filter.value)}
          >
            {$t(filter.labelKey)}
          </Button>
        {/each}
      </div>

      {#if skillOptions.length}
        <div class="mt-2 flex flex-wrap items-center gap-2">
          <Button
            size="xs"
            class="rounded-full"
            variant={skillFilter === '' ? 'secondary' : 'ghost'}
            onclick={() => (skillFilter = '')}
          >
            {$t('practice.catalog.all_skills')}
          </Button>
          {#each skillOptions as skill (skill.id)}
            <Button
              size="xs"
              class="rounded-full"
              variant={skillFilter === skill.id ? 'secondary' : 'ghost'}
              onclick={() => (skillFilter = skill.id)}
            >
              {skill.name}
            </Button>
          {/each}
        </div>
      {/if}

      <div class="mt-4 flex flex-col gap-2">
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
