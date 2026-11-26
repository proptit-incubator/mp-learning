<script lang="ts">
  import { untrack } from 'svelte';
  import * as Table from '@cio/ui/base/table';
  import { Button } from '@cio/ui/base/button';
  import { Checkbox } from '@cio/ui/base/checkbox';
  import { Label } from '@cio/ui/base/label';
  import * as Select from '@cio/ui/base/select';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { currentOrg } from '$lib/utils/store/org';
  import { profile } from '$lib/utils/store/user';
  import { calDateDiff } from '$lib/utils/functions/date';
  import { t } from '$lib/utils/functions/translations';
  import { PracticeResultsApi } from '../api/practice-results.svelte';
  import { formatCallDuration, scoreToneClass } from '../utils/practice-utils';
  import { practiceResultsSearch } from '../utils/practice-results-context';
  import type {
    PendingPracticeResults,
    PracticeResult,
    PracticeResultsFilters,
    PracticeResultsMode
  } from '../utils/types';
  import DifficultyIndicator from './difficulty-indicator.svelte';

  interface Props {
    initialMode: PracticeResultsMode;
    initialPage: number;
    initialFilters: PracticeResultsFilters;
    onSelectionChange: (mode: PracticeResultsMode, page: number, filters: PracticeResultsFilters) => void;
  }

  let { initialMode, initialPage, initialFilters, onSelectionChange }: Props = $props();
  let mode = $state(untrack(() => initialMode));
  const resultsApi = new PracticeResultsApi();
  let loadedOrgId = '';
  let loadedProfileId = '';
  let hasLoadedScope = false;

  const isCurrentScope = $derived(
    Boolean($currentOrg.id && $profile.id) &&
      resultsApi.organizationId === $currentOrg.id &&
      resultsApi.profileId === $profile.id
  );
  const pending = $derived(isCurrentScope ? resultsApi.pending : null);
  const filters = $derived(isCurrentScope ? resultsApi.filters : initialFilters);
  const scenarioOptions = $derived(isCurrentScope ? resultsApi.scenarioOptions : null);
  const selectedScenario = $derived(scenarioOptions?.find((scenario) => scenario.id === filters.scenarioId));
  const hasFilters = $derived(Boolean(filters.scenarioId || filters.waiting48h));
  const visibleResults = $derived(mode === 'pending' ? pending?.calls : isCurrentScope ? resultsApi.recent : null);
  const isLoading = $derived(
    !isCurrentScope || (mode === 'pending' ? resultsApi.isLoadingPending : resultsApi.isLoadingRecent)
  );

  $effect(() => {
    const organizationId = $currentOrg.id;
    const profileId = $profile.id;
    if (organizationId === loadedOrgId && profileId === loadedProfileId) return;

    loadedOrgId = organizationId;
    loadedProfileId = profileId;
    untrack(() => {
      const requestedPage = hasLoadedScope ? 1 : initialPage;
      const requestedFilters = hasLoadedScope ? {} : initialFilters;
      if (organizationId && profileId && hasLoadedScope) onSelectionChange(mode, requestedPage, requestedFilters);
      if (organizationId && profileId) hasLoadedScope = true;
      resultsApi.loadScope(organizationId, profileId, requestedPage, requestedFilters);
    });
  });

  $effect(() => {
    const queue = pending;
    if (!queue) return;

    untrack(() => onSelectionChange(mode, queue.page, resultsApi.filters));
  });

  function selectMode(nextMode: PracticeResultsMode) {
    mode = nextMode;
    onSelectionChange(mode, isCurrentScope ? resultsApi.pendingPage : initialPage, filters);
  }

  function changePage(nextPage: number) {
    if (!pending || resultsApi.isLoadingPending || nextPage < 1 || nextPage > pending.totalPages) return;

    onSelectionChange(mode, nextPage, filters);
    void resultsApi.loadPending(nextPage);
  }

  function changeFilters(nextFilters: PracticeResultsFilters) {
    if (!isCurrentScope) return;

    onSelectionChange(mode, 1, nextFilters);
    void resultsApi.loadPending(1, nextFilters);
  }

  function selectScenario(scenarioId: string) {
    if (scenarioId && !scenarioOptions?.some((scenario) => scenario.id === scenarioId)) return;

    changeFilters({ ...filters, scenarioId: scenarioId || undefined });
  }

  function resetFilters() {
    changeFilters({});
  }

  function retry() {
    if (mode === 'pending') void resultsApi.loadPending();
    else void resultsApi.loadRecent();
  }
</script>

{#snippet resultScore(result: PracticeResult)}
  {#if result.status === 'ACTIVE'}
    <span class="ui:text-muted-foreground text-xs font-normal">{$t('practice.history.in_progress')}</span>
  {:else}
    {result.reviewScore ?? result.score ?? '—'}
    <span class="ui:text-muted-foreground block text-xs font-normal">
      {#if result.passed !== null}
        {$t(result.passed ? 'practice.status.passed' : 'practice.status.not_passed')}
      {/if}
      {#if result.reviewedAt}· {$t('practice.admin.table.reviewed')}{/if}
    </span>
  {/if}
{/snippet}

{#snippet resultAction(result: PracticeResult, mobile = false)}
  <Button
    size={mobile ? 'sm' : 'xs'}
    class={mobile ? 'w-full' : ''}
    variant={result.status === 'ENDED' && !result.reviewedAt ? 'default' : 'outline'}
    href={`/practice/calls/${result.id}?${practiceResultsSearch(mode, resultsApi.pendingPage, filters)}`}
  >
    {$t(
      result.status === 'ENDED' && !result.reviewedAt ? 'practice.admin.results.review' : 'practice.admin.table.view'
    )}
  </Button>
{/snippet}

{#snippet pagination(queue: PendingPracticeResults, mobileOnly = false)}
  <nav
    class="flex flex-wrap items-center justify-between gap-2 {mobileOnly ? 'md:hidden' : ''}"
    aria-label={$t('practice.admin.results.pagination')}
  >
    <span class="ui:text-muted-foreground text-sm tabular-nums" aria-live={mobileOnly ? undefined : 'polite'}>
      {$t('practice.admin.results.page', { page: queue.page, pages: queue.totalPages })}
    </span>
    <div class="flex gap-2">
      <Button
        size="sm"
        variant="outline"
        disabled={isLoading || queue.page <= 1}
        onclick={() => changePage(queue.page - 1)}
      >
        {$t('practice.admin.results.previous')}
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={isLoading || queue.page >= queue.totalPages}
        onclick={() => changePage(queue.page + 1)}
      >
        {$t('practice.admin.results.next')}
      </Button>
    </div>
  </nav>
{/snippet}

<div class="min-w-0 space-y-3">
  <div class="flex flex-wrap items-center gap-2" role="group" aria-label={$t('practice.admin.tabs.results')}>
    <Button
      size="sm"
      variant={mode === 'pending' ? 'default' : 'outline'}
      aria-pressed={mode === 'pending'}
      onclick={() => selectMode('pending')}
    >
      {$t('practice.admin.results.pending')}
      {#if pending && !resultsApi.isLoadingPending}
        <span class="tabular-nums">({pending.total})</span>
      {/if}
    </Button>
    <Button
      size="sm"
      variant={mode === 'recent' ? 'default' : 'outline'}
      aria-pressed={mode === 'recent'}
      onclick={() => selectMode('recent')}
    >
      {$t('practice.admin.results.recent')}
    </Button>
  </div>

  <p class="ui:text-muted-foreground text-sm">
    {$t(mode === 'pending' ? 'practice.admin.results.pending_order' : 'practice.admin.results.recent_description')}
  </p>

  {#if mode === 'pending'}
    <div class="ui:bg-card min-w-0 space-y-3 rounded-lg border p-3">
      <div class="grid min-w-0 gap-3 sm:grid-cols-2 sm:items-start">
        <div class="grid min-w-0 gap-1.5">
          <Label for="practice-results-scenario">{$t('practice.admin.table.scenario')}</Label>
          <Select.Root
            type="single"
            value={filters.scenarioId ?? ''}
            onValueChange={selectScenario}
            disabled={!scenarioOptions}
          >
            <Select.Trigger
              id="practice-results-scenario"
              class="w-full max-w-full"
              data-testid="practice-results-scenario"
            >
              <span class="truncate">
                {selectedScenario?.title ??
                  $t(filters.scenarioId ? 'practice.admin.results.unavailable_scenario' : 'practice.admin.results.all_scenarios')}
              </span>
            </Select.Trigger>
            <Select.Content>
              <Select.Item value="">{$t('practice.admin.results.all_scenarios')}</Select.Item>
              {#each scenarioOptions ?? [] as scenario (scenario.id)}
                <Select.Item value={scenario.id} label={scenario.title}>{scenario.title}</Select.Item>
              {/each}
            </Select.Content>
          </Select.Root>
        </div>
        <div class="flex min-w-0 items-start gap-2 sm:pt-6">
          <Checkbox
            id="practice-results-waiting"
            class="mt-0.5"
            checked={Boolean(filters.waiting48h)}
            disabled={!isCurrentScope}
            onCheckedChange={(checked) => changeFilters({ ...filters, waiting48h: checked })}
            aria-describedby="practice-results-waiting-description"
          />
          <div class="min-w-0 space-y-1">
            <Label for="practice-results-waiting">{$t('practice.admin.results.waiting_48h')}</Label>
            <p id="practice-results-waiting-description" class="ui:text-muted-foreground text-xs">
              {$t('practice.admin.results.waiting_48h_description')}
            </p>
          </div>
        </div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="ui:text-muted-foreground text-sm tabular-nums" role="status" data-testid="practice-results-count">
          {#if pending}
            {$t('practice.admin.results.filtered_total', { count: pending.total })}
          {:else if isLoading}
            {$t('practice.admin.results.loading')}
          {/if}
        </p>
        <Button
          size="sm"
          variant="outline"
          disabled={!isCurrentScope || !hasFilters}
          onclick={resetFilters}
          testId="practice-results-reset"
        >
          {$t('practice.admin.results.reset_filters')}
        </Button>
      </div>
    </div>
  {/if}

  {#if mode === 'pending' && pending && pending.totalPages > 1}
    {@render pagination(pending, true)}
  {/if}

  <div aria-busy={isLoading} class="min-w-0">
    {#if isLoading}
      <Skeleton class="h-48 w-full rounded-md" />
      <span class="sr-only" role="status">{$t('practice.admin.results.loading')}</span>
    {:else if !visibleResults}
      <div class="flex flex-col items-center gap-3 rounded-md border border-dashed px-4 py-8 text-center">
        <p class="ui:text-muted-foreground text-sm" role="alert">
          {$t(mode === 'pending' ? 'practice.admin.results.pending_failed' : 'practice.admin.results.recent_failed')}
        </p>
        <Button size="sm" variant="outline" onclick={retry}>{$t('practice.admin.results.retry')}</Button>
      </div>
    {:else if visibleResults.length === 0 && mode === 'pending' && hasFilters}
      <div
        class="flex flex-col items-center gap-3 rounded-md border border-dashed px-4 py-8 text-center"
        data-testid="practice-results-no-matches"
      >
        <p class="ui:text-muted-foreground text-sm" role="status">{$t('practice.admin.results.no_matches')}</p>
        <Button size="sm" variant="outline" onclick={resetFilters}>{$t('practice.admin.results.reset_filters')}</Button>
      </div>
    {:else if visibleResults.length === 0}
      <p class="ui:text-muted-foreground rounded-md border border-dashed px-4 py-10 text-center text-sm" role="status">
        {$t(mode === 'pending' ? 'practice.admin.results.pending_empty' : 'practice.admin.results_empty')}
      </p>
    {:else}
      <ul class="space-y-3 md:hidden">
        {#each visibleResults as result (result.id)}
          <li class="ui:bg-card min-w-0 space-y-3 rounded-xl border p-3">
            <div class="min-w-0">
              <p class="text-sm font-medium break-words">{result.learnerName}</p>
              <p class="ui:text-muted-foreground text-xs break-all">{result.learnerEmail ?? ''}</p>
            </div>
            <div>
              <p class="text-sm break-words">{result.scenarioTitle}</p>
              <DifficultyIndicator difficulty={result.difficulty} />
            </div>
            <dl class="grid grid-cols-2 gap-2 text-sm">
              <div>
                <dt class="ui:text-muted-foreground text-xs">{$t('practice.admin.table.score')}</dt>
                <dd class="font-semibold tabular-nums {scoreToneClass(result.reviewScore ?? result.score)}">
                  {@render resultScore(result)}
                </dd>
              </div>
              <div>
                <dt class="ui:text-muted-foreground text-xs">{$t('practice.admin.table.duration')}</dt>
                <dd class="tabular-nums">
                  {result.durationSeconds === null ? '—' : formatCallDuration(result.durationSeconds)}
                </dd>
              </div>
              <div class="col-span-2">
                <dt class="ui:text-muted-foreground text-xs">{$t('practice.admin.table.date')}</dt>
                <dd>{calDateDiff(result.startedAt)}</dd>
              </div>
            </dl>
            {@render resultAction(result, true)}
          </li>
        {/each}
      </ul>

      <div class="ui:bg-card hidden min-w-0 rounded-xl border md:block">
        <Table.Root>
          <Table.Header>
            <Table.Row>
              <Table.Head>{$t('practice.admin.table.employee')}</Table.Head>
              <Table.Head>{$t('practice.admin.table.scenario')}</Table.Head>
              <Table.Head class="text-right">{$t('practice.admin.table.score')}</Table.Head>
              <Table.Head class="text-right">{$t('practice.admin.table.duration')}</Table.Head>
              <Table.Head>{$t('practice.admin.table.date')}</Table.Head>
              <Table.Head class="text-right">{$t('practice.admin.table.view')}</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each visibleResults as result (result.id)}
              <Table.Row>
                <Table.Cell>
                  <p class="text-sm font-medium">{result.learnerName}</p>
                  <p class="ui:text-muted-foreground text-xs">{result.learnerEmail ?? ''}</p>
                </Table.Cell>
                <Table.Cell>
                  <p class="max-w-[280px] truncate text-sm">{result.scenarioTitle}</p>
                  <DifficultyIndicator difficulty={result.difficulty} />
                </Table.Cell>
                <Table.Cell
                  class="text-right font-semibold tabular-nums {scoreToneClass(result.reviewScore ?? result.score)}"
                >
                  {@render resultScore(result)}
                </Table.Cell>
                <Table.Cell class="text-right tabular-nums">
                  {result.durationSeconds === null ? '—' : formatCallDuration(result.durationSeconds)}
                </Table.Cell>
                <Table.Cell class="ui:text-muted-foreground text-sm">{calDateDiff(result.startedAt)}</Table.Cell>
                <Table.Cell class="text-right">{@render resultAction(result)}</Table.Cell>
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
      </div>
    {/if}
  </div>

  {#if mode === 'pending' && pending && pending.totalPages > 1}
    {@render pagination(pending)}
  {/if}
</div>
