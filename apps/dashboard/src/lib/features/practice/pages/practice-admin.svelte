<script lang="ts">
  import { onDestroy, onMount, untrack } from 'svelte';
  import { goto, replaceState } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import * as DropdownMenu from '@cio/ui/base/dropdown-menu';
  import * as Page from '@cio/ui/base/page';
  import * as Select from '@cio/ui/base/select';
  import * as Table from '@cio/ui/base/table';
  import * as UnderlineTabs from '@cio/ui/custom/underline-tabs';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { Input } from '@cio/ui/base/input';
  import { Label } from '@cio/ui/base/label';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Switch } from '@cio/ui/base/switch';
  import { Empty } from '@cio/ui/custom/empty';
  import { IconButton } from '@cio/ui/custom/icon-button';
  import EllipsisVerticalIcon from '@lucide/svelte/icons/ellipsis-vertical';
  import PhoneCallIcon from '@lucide/svelte/icons/phone-call';
  import SearchIcon from '@lucide/svelte/icons/search';
  import { isMobileStore } from '@cio/ui/hooks/is-mobile.svelte';

  import { DeleteModal } from '$features/ui';
  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { practiceApi } from '$features/practice/api/practice.svelte';
  import { skillsApi } from '$features/skills/api/skills.svelte';
  import { scenarioAssistant } from '$features/practice/api/scenario-assistant.svelte';
  import { sidePanel } from '$features/side-panel';
  import {
    PRACTICE_ASSISTANT_PANEL_ID,
    practiceAssistantPanelDefinition
  } from '$features/practice/utils/assistant-panel';
  import {
    CustomerAvatar,
    DifficultyIndicator,
    PracticeStatsOverview,
    ScenarioFormDialog
  } from '$features/practice/components';
  import PracticeResults from '$features/practice/components/practice-results.svelte';
  import CoachStudio from '$features/coach/components/coach-studio.svelte';
  import { scenarioToDraft, scoreToneClass } from '$features/practice/utils/practice-utils';
  import { DEFAULT_SCENARIO_LIBRARY_FILTERS, filterScenarioLibrary } from '$features/practice/utils/scenario-library';
  import {
    PRACTICE_RESULTS_QUERY_KEYS,
    practiceResultsSearch,
    readPracticeResultsSelection
  } from '$features/practice/utils/practice-results-context';
  import type {
    ManagedPracticeScenario,
    PracticeResultsFilters,
    PracticeResultsMode,
    PracticeScenarioDraft,
    ScenarioLibraryFilters,
    ScenarioFormMode
  } from '$features/practice/utils/types';

  const resultsSelection = $derived(readPracticeResultsSelection(page.url.searchParams));
  let activeTab = $state(untrack(() => (resultsSelection ? 'results' : 'scenarios')));
  let isFormOpen = $state(false);
  let formKey = $state(0);
  let editingScenario = $state<ManagedPracticeScenario | null>(null);
  let formDraft = $state<PracticeScenarioDraft | null>(null);
  let formMode = $state<ScenarioFormMode>('manual');
  let deletingScenario = $state<ManagedPracticeScenario | null>(null);
  let isDeleteOpen = $state(false);
  let loadedOrgId = '';
  let filters = $state<ScenarioLibraryFilters>({ ...DEFAULT_SCENARIO_LIBRARY_FILTERS });
  let searchDraft = $state('');
  let isComposing = false;

  const managedScenarios = $derived(
    $currentOrg.id && practiceApi.managedScenariosOrgId === $currentOrg.id ? practiceApi.managedScenarios : null
  );
  const skillsReady = $derived(Boolean($currentOrg.id) && skillsApi.skillsOrgId === $currentOrg.id);
  const skillOptions = $derived(
    skillsReady ? [...(skillsApi.skills ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'vi')) : []
  );
  const skillNames = $derived(new Map(skillOptions.map((skill) => [skill.id, skill.name])));
  const visibleScenarios = $derived(filterScenarioLibrary(managedScenarios ?? [], filters));
  const hasFilters = $derived(
    Boolean(searchDraft || filters.publication !== 'ALL' || filters.difficulty !== 'ALL' || filters.skillId)
  );
  const publicationOptions = [
    { value: 'ALL', labelKey: 'practice.admin.library.all_publications' },
    { value: 'PUBLISHED', labelKey: 'practice.admin.library.published' },
    { value: 'DRAFT', labelKey: 'practice.admin.library.draft' }
  ] as const;
  const difficultyOptions = [
    { value: 'ALL', labelKey: 'practice.admin.library.all_difficulties' },
    { value: 'EASY', labelKey: 'practice.difficulty.easy' },
    { value: 'MEDIUM', labelKey: 'practice.difficulty.medium' },
    { value: 'HARD', labelKey: 'practice.difficulty.hard' }
  ] as const;

  $effect(() => {
    const organizationId = $currentOrg.id;
    if (organizationId === loadedOrgId) return;

    const previousOrgId = loadedOrgId;
    loadedOrgId = organizationId;
    untrack(() => {
      resetFilters();
      if (previousOrgId) {
        isFormOpen = false;
        editingScenario = null;
        formDraft = null;
        isDeleteOpen = false;
        deletingScenario = null;
      }
      if (!organizationId) return;

      void practiceApi.listManagedScenarios();
      void skillsApi.listSkills(true);
      if (!practiceApi.capabilities) void practiceApi.loadCapabilities();
    });
  });

  function resetFilters() {
    searchDraft = '';
    isComposing = false;
    Object.assign(filters, DEFAULT_SCENARIO_LIBRARY_FILTERS);
  }

  sidePanel.register(practiceAssistantPanelDefinition);

  onMount(() => {
    if (!isMobileStore.current) openAssistant();
  });

  onDestroy(() => {
    sidePanel.unregister(PRACTICE_ASSISTANT_PANEL_ID);
  });

  function openAssistant() {
    sidePanel.open(PRACTICE_ASSISTANT_PANEL_ID, { onOpenDraft: openAssistantDraft });
  }

  function editWithAssistant(scenario: ManagedPracticeScenario) {
    scenarioAssistant.editScenario(scenario);
    openAssistant();
  }

  function openForm(
    scenario: ManagedPracticeScenario | null,
    draft: PracticeScenarioDraft | null = null,
    mode: ScenarioFormMode = 'manual'
  ) {
    practiceApi.resetErrors();
    editingScenario = scenario;
    formDraft = draft;
    formMode = mode;
    formKey += 1;
    isFormOpen = true;
  }

  function openAssistantDraft() {
    const draftCopy = { ...scenarioAssistant.draft };
    openForm(scenarioAssistant.scenario, draftCopy, 'assistant');
  }

  function openDuplicate(scenario: ManagedPracticeScenario) {
    if (!skillsReady) return;

    const draft = scenarioToDraft(scenario);
    const activeSkillIds = new Set(
      (skillsApi.skills ?? []).filter((skill) => skill.status === 'ACTIVE').map((skill) => skill.id)
    );
    draft.title = t.get('practice.admin.form.copy_title', { title: draft.title }).slice(0, 160);
    draft.skillIds = scenario.skillIds.filter((id) => activeSkillIds.has(id));
    draft.isPublished = false;
    openForm(null, draft, 'duplicate');
  }

  function askDelete(scenario: ManagedPracticeScenario) {
    deletingScenario = scenario;
    isDeleteOpen = true;
  }

  async function confirmDelete() {
    if (!deletingScenario) return;

    const deleted = await practiceApi.deleteScenario(deletingScenario.id);
    if (!deleted) return;

    isDeleteOpen = false;
    deletingScenario = null;
  }

  function setPublished(scenario: ManagedPracticeScenario, isPublished: boolean) {
    const successKey = isPublished ? 'practice.admin.snackbar.published' : 'practice.admin.snackbar.unpublished';
    void practiceApi.updateScenario(scenario.id, { isPublished }, successKey);
  }

  function updateResultsSelection(
    mode: PracticeResultsMode | null,
    pendingPage = 1,
    filters: PracticeResultsFilters = {}
  ) {
    const url = new URL(page.url);
    for (const key of PRACTICE_RESULTS_QUERY_KEYS) url.searchParams.delete(key);
    if (mode) {
      for (const [key, value] of new URLSearchParams(practiceResultsSearch(mode, pendingPage, filters))) {
        url.searchParams.set(key, value);
      }
    }

    if (url.search === page.url.search) return;

    replaceState(resolve(`${url.pathname}${url.search}${url.hash}`, {}), page.state);
  }

  function selectTab(value: string) {
    activeTab = value;
    if (value === 'results') {
      updateResultsSelection(
        resultsSelection?.mode ?? 'pending',
        resultsSelection?.page ?? 1,
        resultsSelection?.filters
      );
    } else updateResultsSelection(null);
  }
</script>

<svelte:head>
  <title>{$t('practice.admin.title')}</title>
</svelte:head>

<Page.Root class="w-full min-w-0">
  <Page.Header>
    <Page.HeaderContent>
      <Page.Title>{$t('practice.admin.title')}</Page.Title>
      <Page.Subtitle>{$t('practice.admin.subtitle')}</Page.Subtitle>
    </Page.HeaderContent>
    <Page.Action>
      <div class="flex flex-wrap gap-2">
        <Button
          variant="outline"
          loading={practiceApi.isSaving}
          onclick={() => practiceApi.addSampleScenarios()}
          testId="practice-scenario-add-samples"
        >
          {$t('practice.admin.add_samples')}
        </Button>
        <Button onclick={() => openForm(null)} testId="practice-scenario-create">{$t('practice.admin.add')}</Button>
      </div>
    </Page.Action>
  </Page.Header>

  <Page.Body>
    {#snippet child()}
      <UnderlineTabs.Root value={activeTab} onValueChange={selectTab} class="min-w-0">
        <UnderlineTabs.List>
          <UnderlineTabs.Trigger value="scenarios">{$t('practice.admin.tabs.scenarios')}</UnderlineTabs.Trigger>
          <UnderlineTabs.Trigger value="results">{$t('practice.admin.tabs.results')}</UnderlineTabs.Trigger>
          <UnderlineTabs.Trigger value="stats">{$t('practice.admin.tabs.stats')}</UnderlineTabs.Trigger>
          <UnderlineTabs.Trigger value="coach">{$t('learning_coach.studio_title')}</UnderlineTabs.Trigger>
        </UnderlineTabs.List>

        <UnderlineTabs.Content value="scenarios" class="mt-4 min-w-0">
          {#if managedScenarios === null}
            <Skeleton class="h-48 w-full rounded-md" />
          {:else}
            <div class="mb-4 flex min-w-0 flex-col gap-3">
              <div class="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div class="grid min-w-0 gap-1.5">
                  <Label for="practice-scenario-search">{$t('practice.admin.library.search')}</Label>
                  <Input
                    id="practice-scenario-search"
                    data-testid="practice-scenario-search"
                    type="search"
                    placeholder={$t('practice.admin.library.search_placeholder')}
                    bind:value={searchDraft}
                    oncompositionstart={() => (isComposing = true)}
                    oncompositionend={(event) => {
                      isComposing = false;
                      filters.search = event.currentTarget.value;
                    }}
                    oninput={(event) => {
                      if (!isComposing && (!(event instanceof InputEvent) || !event.isComposing)) {
                        filters.search = event.currentTarget.value;
                      }
                    }}
                  />
                </div>
                <div class="grid min-w-0 gap-1.5">
                  <Label for="practice-scenario-publication">{$t('practice.admin.library.publication')}</Label>
                  <Select.Root type="single" bind:value={filters.publication}>
                    <Select.Trigger id="practice-scenario-publication" class="w-full max-w-full">
                      {$t(
                        publicationOptions.find((option) => option.value === filters.publication)?.labelKey ??
                          'practice.admin.library.all_publications'
                      )}
                    </Select.Trigger>
                    <Select.Content>
                      {#each publicationOptions as option (option.value)}
                        <Select.Item value={option.value}>{$t(option.labelKey)}</Select.Item>
                      {/each}
                    </Select.Content>
                  </Select.Root>
                </div>
                <div class="grid min-w-0 gap-1.5">
                  <Label for="practice-scenario-difficulty">{$t('practice.admin.table.difficulty')}</Label>
                  <Select.Root type="single" bind:value={filters.difficulty}>
                    <Select.Trigger id="practice-scenario-difficulty" class="w-full max-w-full">
                      {$t(
                        difficultyOptions.find((option) => option.value === filters.difficulty)?.labelKey ??
                          'practice.admin.library.all_difficulties'
                      )}
                    </Select.Trigger>
                    <Select.Content>
                      {#each difficultyOptions as option (option.value)}
                        <Select.Item value={option.value}>{$t(option.labelKey)}</Select.Item>
                      {/each}
                    </Select.Content>
                  </Select.Root>
                </div>
                <div class="grid min-w-0 gap-1.5">
                  <Label for="practice-scenario-skill">{$t('practice.admin.library.linked_skill')}</Label>
                  <Select.Root type="single" bind:value={filters.skillId} disabled={!skillsReady}>
                    <Select.Trigger id="practice-scenario-skill" class="w-full max-w-full">
                      {skillNames.get(filters.skillId) ?? $t('practice.catalog.all_skills')}
                    </Select.Trigger>
                    <Select.Content>
                      <Select.Item value="">{$t('practice.catalog.all_skills')}</Select.Item>
                      {#each skillOptions as skill (skill.id)}
                        <Select.Item value={skill.id}>{skill.name}</Select.Item>
                      {/each}
                    </Select.Content>
                  </Select.Root>
                </div>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p
                  class="ui:text-muted-foreground text-sm tabular-nums"
                  role="status"
                  data-testid="practice-scenario-count"
                >
                  {$t('practice.admin.library.count', {
                    count: visibleScenarios.length,
                    total: managedScenarios.length
                  })}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onclick={resetFilters}
                  disabled={!hasFilters}
                  testId="practice-scenario-reset"
                >
                  {$t('practice.admin.library.reset')}
                </Button>
              </div>
            </div>
          {/if}

          {#if managedScenarios !== null && managedScenarios.length === 0}
            <Empty
              title={$t('practice.admin.empty.title')}
              description={$t('practice.admin.empty.description')}
              icon={PhoneCallIcon}
              variant="page"
            >
              <div class="flex flex-wrap justify-center gap-2">
                <Button
                  variant="outline"
                  loading={practiceApi.isSaving}
                  onclick={() => practiceApi.addSampleScenarios()}
                >
                  {$t('practice.admin.add_samples')}
                </Button>
                <Button onclick={() => openForm(null)}>{$t('practice.admin.add')}</Button>
              </div>
            </Empty>
          {:else if managedScenarios !== null && visibleScenarios.length === 0}
            <Empty
              title={$t('practice.admin.library.no_matches')}
              description={$t('practice.admin.library.no_matches_description')}
              icon={SearchIcon}
              variant="page"
              data-testid="practice-scenario-no-matches"
            >
              <Button variant="outline" onclick={resetFilters}>{$t('practice.admin.library.reset')}</Button>
            </Empty>
          {:else if managedScenarios !== null}
            <div class="ui:bg-card min-w-0 rounded-xl border">
              <Table.Root>
                <Table.Header>
                  <Table.Row>
                    <Table.Head>{$t('practice.admin.table.scenario')}</Table.Head>
                    <Table.Head>{$t('practice.admin.table.skills')}</Table.Head>
                    <Table.Head class="text-right">{$t('practice.admin.table.calls')}</Table.Head>
                    <Table.Head class="text-right">{$t('practice.admin.table.average')}</Table.Head>
                    <Table.Head>{$t('practice.admin.table.published')}</Table.Head>
                    <Table.Head class="text-right">{$t('practice.admin.table.actions')}</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {#each visibleScenarios as scenario (scenario.id)}
                    <Table.Row>
                      <Table.Cell>
                        <Button
                          variant="ghost"
                          class="h-auto justify-start gap-3 px-0 py-0 text-left hover:bg-transparent"
                          onclick={() => openForm(scenario)}
                        >
                          <CustomerAvatar name={scenario.customerName} size="sm" />
                          <span class="min-w-0">
                            <span class="block max-w-[240px] truncate text-sm font-medium">{scenario.title}</span>
                            <span
                              class="ui:text-muted-foreground flex max-w-[240px] items-center gap-2 text-xs font-normal"
                            >
                              <DifficultyIndicator difficulty={scenario.difficulty} />
                              <span class="truncate">{scenario.customerName}</span>
                            </span>
                          </span>
                        </Button>
                      </Table.Cell>
                      <Table.Cell>
                        <div class="flex max-w-[200px] flex-wrap gap-1">
                          {#each scenario.skillIds as skillId (skillId)}
                            <Badge variant="secondary" class="font-normal">{skillNames.get(skillId) ?? '…'}</Badge>
                          {:else}
                            <button
                              type="button"
                              class="text-xs text-amber-600 hover:underline"
                              onclick={() => openForm(scenario)}
                            >
                              {$t('practice.admin.table.no_skills')}
                            </button>
                          {/each}
                        </div>
                      </Table.Cell>
                      <Table.Cell class="text-right tabular-nums">{scenario.callCount}</Table.Cell>
                      <Table.Cell class="text-right font-medium tabular-nums {scoreToneClass(scenario.averageScore)}">
                        {scenario.averageScore ?? '—'}
                      </Table.Cell>
                      <Table.Cell>
                        <Switch
                          checked={scenario.isPublished}
                          onCheckedChange={(checked) => setPublished(scenario, checked)}
                          aria-label={$t('practice.admin.table.published')}
                        />
                      </Table.Cell>
                      <Table.Cell class="text-right">
                        <DropdownMenu.Root>
                          <DropdownMenu.Trigger>
                            {#snippet child({ props })}
                              <IconButton {...props} size="icon-sm" aria-label={$t('practice.admin.actions.menu')}>
                                <EllipsisVerticalIcon class="size-4" />
                              </IconButton>
                            {/snippet}
                          </DropdownMenu.Trigger>
                          <DropdownMenu.Content align="end">
                            <DropdownMenu.Item onclick={() => openForm(scenario)}>
                              {$t('practice.admin.actions.edit')}
                            </DropdownMenu.Item>
                            <DropdownMenu.Item onclick={() => editWithAssistant(scenario)}>
                              {$t('practice.admin.actions.edit_with_ai')}
                            </DropdownMenu.Item>
                            <DropdownMenu.Item disabled={!skillsReady} onclick={() => openDuplicate(scenario)}>
                              {$t('practice.admin.actions.duplicate')}
                            </DropdownMenu.Item>
                            <DropdownMenu.Item onclick={() => goto(`/lms/practice/${scenario.id}`)}>
                              {$t('practice.admin.actions.try')}
                            </DropdownMenu.Item>
                            <DropdownMenu.Separator />
                            <DropdownMenu.Item variant="destructive" onclick={() => askDelete(scenario)}>
                              {$t('practice.admin.actions.delete')}
                            </DropdownMenu.Item>
                          </DropdownMenu.Content>
                        </DropdownMenu.Root>
                      </Table.Cell>
                    </Table.Row>
                  {/each}
                </Table.Body>
              </Table.Root>
            </div>
          {/if}
        </UnderlineTabs.Content>

        <UnderlineTabs.Content value="results" class="mt-4 min-w-0">
          {#if activeTab === 'results'}
            <PracticeResults
              initialMode={resultsSelection?.mode ?? 'pending'}
              initialPage={resultsSelection?.page ?? 1}
              initialFilters={resultsSelection?.filters ?? {}}
              onSelectionChange={updateResultsSelection}
            />
          {/if}
        </UnderlineTabs.Content>

        <UnderlineTabs.Content value="stats" class="mt-4">
          {#if activeTab === 'stats'}
            <PracticeStatsOverview />
          {/if}
        </UnderlineTabs.Content>
        <UnderlineTabs.Content value="coach" class="mt-4 min-w-0">
          {#if activeTab === 'coach' && $currentOrg.id}
            {#key $currentOrg.id}<CoachStudio />{/key}
          {/if}
        </UnderlineTabs.Content>
      </UnderlineTabs.Root>
    {/snippet}
  </Page.Body>
</Page.Root>

{#if isFormOpen}
  {#key formKey}
    <ScenarioFormDialog
      bind:open={isFormOpen}
      scenario={editingScenario}
      initialDraft={formDraft}
      mode={formMode}
      onSaved={formMode === 'assistant' ? (title) => scenarioAssistant.finish(title) : undefined}
      voices={practiceApi.capabilities?.voices ?? []}
      defaultVoice={practiceApi.capabilities?.defaultVoice ?? ''}
    />
  {/key}
{/if}

<DeleteModal bind:open={isDeleteOpen} isLoading={practiceApi.isSaving} onDelete={confirmDelete} />
