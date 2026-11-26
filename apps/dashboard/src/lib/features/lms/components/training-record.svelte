<script lang="ts">
  import { untrack } from 'svelte';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import * as InputGroup from '@cio/ui/base/input-group';
  import { Label } from '@cio/ui/base/label';
  import Award from '@lucide/svelte/icons/award';
  import BookOpen from '@lucide/svelte/icons/book-open';
  import Download from '@lucide/svelte/icons/download';
  import Search from '@lucide/svelte/icons/search';
  import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
  import { locale, t } from '$lib/utils/functions/translations';
  import { TrainingRecordApi } from '../api/training-record.svelte';
  import {
    filterTrainingRecord,
    getTrainingRecordFilterOptions,
    selectTrainingRecordScope,
    toTrainingRecordCsv,
    TRAINING_RECORD_CATEGORIES
  } from '../utils/training-record';
  import type { TrainingRecordCategory, TrainingRecordFeed, TrainingRecordFilters, TrainingRecordScope } from '../utils/types';

  const recordApi = new TrainingRecordApi();
  let feed = $state<TrainingRecordFeed>({ status: 'loading' });
  let attempt = $state(0);
  let scope = $state<TrainingRecordScope>('current');
  let category = $state<TrainingRecordCategory>('all');
  let search = $state('');
  let status = $state<TrainingRecordFilters['status']>('all');
  let year = $state('all');
  let filtersOpen = $state(false);
  const allRows = $derived(feed.status === 'ready' ? feed.data.items : []);
  const currentRows = $derived(selectTrainingRecordScope(allRows, 'current'));
  const historyRows = $derived(selectTrainingRecordScope(allRows, 'history'));
  const rows = $derived(scope === 'current' ? currentRows : historyRows);
  const visibleRows = $derived(filterTrainingRecord(rows, category, { search, status, year }));
  const options = $derived(getTrainingRecordFilterOptions(rows));
  const advancedFilterCount = $derived(Number(status !== 'all') + Number(year !== 'all'));
  const hasFilters = $derived(category !== 'all' || Boolean(search.trim()) || advancedFilterCount > 0);
  const dateFormatter = $derived(
    new Intl.DateTimeFormat($locale || 'vi', { dateStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' })
  );

  $effect(() => {
    const requestAttempt = attempt;
    const controller = new AbortController();
    untrack(() => void load(requestAttempt, controller.signal));
    return () => controller.abort();
  });

  async function load(requestAttempt: number, signal: AbortSignal) {
    feed = { status: 'loading' };
    const data = await recordApi.load(signal);
    if (signal.aborted || requestAttempt !== attempt) return;

    feed = data === null ? { status: 'error' } : { status: 'ready', data };
  }

  function clearFilters() {
    category = 'all';
    search = '';
    status = 'all';
    year = 'all';
  }

  function changeScope(next: TrainingRecordScope) {
    if (scope === next) return;

    scope = next;
    clearFilters();
    filtersOpen = false;
  }

  function downloadRecord() {
    if (feed.status !== 'ready' || !visibleRows.length) return;

    const csv = toTrainingRecordCsv(visibleRows, (key) => $t(key));
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${$t('training_record.csv.filename')}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
</script>

<div class="mx-auto grid w-full max-w-3xl min-w-0 gap-4" data-testid="training-record">
  {#if feed.status === 'ready' && (historyRows.length || feed.data.truncated)}
    <div class="grid gap-2">
      <div role="group" aria-label={$t('training_record.scope_label')} class="flex flex-wrap gap-2">
        <Button
          variant={scope === 'current' ? 'default' : 'outline'}
          size="sm"
          class="min-h-10"
          aria-pressed={scope === 'current'}
          testId="training-record-current"
          onclick={() => changeScope('current')}
        >
          {$t('training_record.current')} ({currentRows.length})
        </Button>
        <Button
          variant={scope === 'history' ? 'default' : 'outline'}
          size="sm"
          class="min-h-10"
          aria-pressed={scope === 'history'}
          testId="training-record-history"
          onclick={() => changeScope('history')}
        >
          {$t('training_record.older')} ({historyRows.length})
        </Button>
      </div>
      <p class="ui:text-muted-foreground text-sm">{$t('training_record.scope_description.' + scope)}</p>
    </div>
  {/if}
  {#if feed.status === 'ready' && feed.data.truncated}
    <p role="status" class="ui:bg-muted rounded-lg p-3 text-sm" data-testid="training-record-truncated">
      {$t('training_record.truncated', { limit: feed.data.limit })}
    </p>
  {/if}
  {#if feed.status === 'ready' && rows.length}
    <div class="grid min-w-0 gap-3">
      <InputGroup.Root class="ui:min-h-11 ui:w-full">
        <InputGroup.Addon><Search aria-hidden="true" /></InputGroup.Addon>
        <InputGroup.Input
          bind:value={search}
          aria-label={$t('training_record.search')}
          placeholder={$t('training_record.search')}
          autocomplete="off"
          data-testid="training-record-search"
        />
      </InputGroup.Root>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label={$t('training_record.filter_label')} class="flex flex-wrap gap-2">
          {#each TRAINING_RECORD_CATEGORIES as option (option)}
            <Button
              variant={category === option ? 'default' : 'outline'}
              size="sm"
              class="min-h-10"
              aria-pressed={category === option}
              testId={'training-record-filter-' + option}
              onclick={() => (category = option)}
            >
              {$t('training_record.categories.' + option)}
            </Button>
          {/each}
        </div>
        <Button
          variant="outline"
          size="sm"
          class="min-h-10"
          aria-expanded={filtersOpen}
          aria-controls="training-record-more-filters"
          testId="training-record-more-filters-toggle"
          onclick={() => (filtersOpen = !filtersOpen)}
        >
          <SlidersHorizontal aria-hidden="true" />
          {$t('training_record.more_filters')}{advancedFilterCount ? ` (${advancedFilterCount})` : ''}
        </Button>
      </div>
      <div id="training-record-more-filters" hidden={!filtersOpen}>
        {#if filtersOpen}
          <div class="ui:bg-card grid min-w-0 gap-3 rounded-xl border p-3 sm:grid-cols-2">
            <div class="grid min-w-0 gap-2">
              <Label for="training-record-status">{$t('training_record.status_filter')}</Label>
              <select
                id="training-record-status"
                class="ui:border-input ui:bg-card ui:focus-visible:border-ring ui:focus-visible:ring-ring/50 min-h-10 w-full min-w-0 rounded-lg border px-3 text-sm focus-visible:ring-[3px] focus-visible:outline-none"
                bind:value={status}
              >
                <option value="all">{$t('training_record.all_statuses')}</option>
                {#each options.statuses as option (option)}
                  <option value={option}>{$t('training_record.status.' + option)}</option>
                {/each}
              </select>
            </div>
            <div class="grid min-w-0 gap-2">
              <Label for="training-record-year">{$t('training_record.year_filter')}</Label>
              <select
                id="training-record-year"
                class="ui:border-input ui:bg-card ui:focus-visible:border-ring ui:focus-visible:ring-ring/50 min-h-10 w-full min-w-0 rounded-lg border px-3 text-sm focus-visible:ring-[3px] focus-visible:outline-none"
                bind:value={year}
              >
                <option value="all">{$t('training_record.all_years')}</option>
                {#each options.years as option (option)}
                  <option value={option}>{option}</option>
                {/each}
              </select>
            </div>
          </div>
        {/if}
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="ui:text-muted-foreground text-sm" aria-live="polite" data-testid="training-record-result-count">
          {$t('training_record.result_count', { shown: visibleRows.length, total: rows.length })}
        </p>
        {#if visibleRows.length}
          <div class="flex flex-wrap items-center gap-2">
            {#if hasFilters}
              <Button variant="ghost" size="sm" class="min-h-10" onclick={clearFilters} testId="training-record-clear">
                {$t('training_record.clear_filters')}
              </Button>
            {/if}
            <Button variant="secondary" size="sm" class="min-h-10 max-w-full" onclick={downloadRecord} testId="training-record-export">
              <Download aria-hidden="true" />{$t('training_record.download')}
            </Button>
          </div>
        {/if}
      </div>
    </div>
  {/if}

  {#if feed.status === 'loading'}
    <p role="status" class="ui:text-muted-foreground text-sm">{$t('training_record.loading')}</p>
  {:else if feed.status === 'error'}
    <div role="alert" class="ui:bg-card flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
      <p class="text-sm">{$t('training_record.error')}</p>
      <Button variant="outline" size="sm" class="min-h-10" onclick={() => attempt++}>
        {$t('mp_workspace.retry')}
      </Button>
    </div>
  {:else if !allRows.length}
    <div
      role="status"
      class="ui:bg-card grid justify-items-center gap-2 rounded-xl border p-6 text-center"
      data-testid="training-record-empty"
    >
      <BookOpen class="ui:text-muted-foreground size-8" aria-hidden="true" />
      <p class="font-semibold">{$t('training_record.empty.all')}</p>
      <p class="ui:text-muted-foreground text-sm">{$t('training_record.empty_description')}</p>
      <Button href="/lms/mylearning" variant="outline" size="sm" class="min-h-10">
        {$t('lms_navigation.my_learning')}
      </Button>
    </div>
  {:else if !rows.length}
    <div role="status" class="ui:bg-card grid justify-items-center gap-2 rounded-xl border p-6 text-center">
      <BookOpen class="ui:text-muted-foreground size-8" aria-hidden="true" />
      <p class="font-semibold">{$t('training_record.empty_scope.' + scope)}</p>
    </div>
  {:else if !visibleRows.length}
    <div
      class="ui:bg-card grid justify-items-center gap-2 rounded-xl border p-6 text-center"
      data-testid="training-record-no-matches"
    >
      <Search class="ui:text-muted-foreground size-8" aria-hidden="true" />
      <p class="font-semibold">{$t('training_record.no_matches')}</p>
      <p class="ui:text-muted-foreground text-sm">{$t('training_record.no_matches_description')}</p>
      <Button variant="outline" size="sm" class="min-h-10" onclick={clearFilters} testId="training-record-clear">
        {$t('training_record.clear_filters')}
      </Button>
    </div>
  {:else}
    <ul
      class="ui:bg-card ui:divide-border divide-y overflow-hidden rounded-xl border"
      aria-label={$t('training_record.title')}
    >
      {#each visibleRows as row (row.id)}
        <li
          class="grid min-w-0 gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
          data-testid={'training-record-row-' + row.category}
          data-status={row.status}
          data-history={row.history ?? undefined}
        >
          <div class="min-w-0 space-y-2">
            <div class="flex flex-wrap items-center gap-2 text-xs">
              {#if row.category === 'certificate'}
                <Award class="ui:text-muted-foreground size-4" aria-hidden="true" />
              {:else}
                <BookOpen class="ui:text-muted-foreground size-4" aria-hidden="true" />
              {/if}
              <span class="ui:text-muted-foreground">{$t('training_record.categories.' + row.category)}</span>
              <Badge
                variant={row.status === 'completed'
                  ? 'success'
                  : row.status === 'revoked' || row.status === 'expired' || row.status === 'certificate_expired'
                    ? 'destructive'
                    : 'secondary'}
              >
                {$t('training_record.status.' + row.status)}
              </Badge>
              {#if row.history}
                <Badge variant="outline">{$t('training_record.history.' + row.history)}</Badge>
              {/if}
            </div>
            <h2 class="text-sm font-semibold [overflow-wrap:anywhere]">{row.title}</h2>
            <p class="ui:text-muted-foreground text-xs">
              {$t('training_record.date.' + (row.status === 'waived' || row.status === 'legacy' ? row.status : row.category))}:
              {#if row.date}
                <time datetime={row.date}>{dateFormatter.format(new Date(row.date))}</time>
              {:else}
                {$t('training_record.date.unavailable')}
              {/if}
            </p>
          </div>
          {#if row.href && row.history === null}
            <Button href={row.href} variant="outline" size="sm" class="min-h-10 justify-self-start sm:justify-self-end">
              {$t(row.status === 'legacy' ? 'certificates.view_legacy_details' : row.category === 'certificate' ? 'certificates.view_certificate' : 'training_record.open_course')}
            </Button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
  <p class="ui:text-muted-foreground text-xs leading-relaxed">{$t('training_record.scope')}</p>
</div>
