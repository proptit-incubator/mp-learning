<script lang="ts">
  import { onDestroy } from 'svelte';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import * as Sheet from '@cio/ui/base/sheet';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { InputField } from '@cio/ui/custom/input-field';
  import { normalizeLearningSearch } from '$features/lms/utils/learning-overview';
  import { t } from '$lib/utils/functions/translations';
  import { LiveTrainingRosterApi } from '../api/live-training.svelte';
  import type { LiveTrainingRoster, LiveTrainingRosterStatus, LiveTrainingSession } from '../utils/types';

  let { session, onRefreshSchedule }: { session: LiveTrainingSession; onRefreshSchedule: () => void } = $props();

  const api = new LiveTrainingRosterApi();
  const statusOptions = ['all', 'attending', 'waiting', 'unable', 'no-response'] as const;
  const statusLabels = {
    all: 'live_training.roster.all',
    attending: 'live_training.rsvp.attending',
    waiting: 'live_training.rsvp.waiting',
    unable: 'live_training.rsvp.unable',
    'no-response': 'live_training.rsvp.no_response'
  };
  let open = $state(false);
  let roster = $state<LiveTrainingRoster | null>(null);
  let failed = $state(false);
  let search = $state<string | number | null>('');
  let filter = $state<LiveTrainingRosterStatus | 'all'>('all');
  let controller: AbortController | undefined;

  const visibleRows = $derived.by(() => {
    const query = normalizeLearningSearch(String(search ?? ''));
    return (roster?.rows ?? []).filter(
      (row) =>
        (filter === 'all' || row.status === filter) &&
        (normalizeLearningSearch(row.name).includes(query) || normalizeLearningSearch(row.employeeCode).includes(query))
    );
  });

  onDestroy(() => controller?.abort());

  async function refresh() {
    controller?.abort();
    controller = new AbortController();
    const signal = controller.signal;
    roster = null;
    failed = false;
    const { courseId, lessonId, startsAt, sessionRevision } = session;
    const result = await api.load({ courseId, lessonId, startsAt, revision: sessionRevision }, signal);
    if (signal.aborted || !open) return;

    roster = result;
    failed = result === null;
  }

  function clearFilters() {
    search = '';
    filter = 'all';
  }

  function handleOpenChange(isOpen: boolean) {
    open = isOpen;
    if (isOpen) {
      void refresh();
      return;
    }

    controller?.abort();
    roster = null;
    failed = false;
    clearFilters();
  }
</script>

<Sheet.Root {open} onOpenChange={handleOpenChange}>
  <Sheet.Trigger>
    {#snippet child({ props })}
      <Button {...props} variant="outline" size="sm" class="min-h-10" testId="live-training-roster-open">
        {$t('live_training.roster.title')}
      </Button>
    {/snippet}
  </Sheet.Trigger>
  <Sheet.Content style="width: min(360px, 100vw); max-width: 100vw;" data-testid="live-training-roster">
    <Sheet.Header>
      <div class="min-w-0 space-y-2 pr-8">
        <Sheet.Title>{$t('live_training.roster.title')}</Sheet.Title>
        <Sheet.Description>{$t('live_training.roster.description')}</Sheet.Description>
        <p class="text-sm font-medium break-words">{session.lessonTitle}</p>
        <p class="ui:text-muted-foreground text-xs break-words">{session.courseTitle}</p>
      </div>
    </Sheet.Header>

    <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4">
      <InputField
        name="live-training-roster-search"
        label={$t('live_training.roster.search')}
        bind:value={search}
        maxLength={100}
        autoComplete={false}
        testId="live-training-roster-search"
      />
      <div role="group" aria-label={$t('live_training.roster.filter')} class="flex flex-wrap gap-2">
        {#each statusOptions as status (status)}
          <Button
            variant={filter === status ? 'default' : 'outline'}
            size="sm"
            class="min-h-11"
            aria-pressed={filter === status}
            onclick={() => (filter = status)}
            testId={`live-training-roster-filter-${status}`}
          >
            {$t(statusLabels[status])}
          </Button>
        {/each}
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <Button variant="outline" size="sm" onclick={clearFilters} disabled={!search && filter === 'all'}>
          {$t('live_training.roster.clear_filters')}
        </Button>
        <Button variant="outline" size="sm" onclick={refresh} disabled={!roster && !failed}>
          {$t('live_training.roster.refresh')}
        </Button>
      </div>

      {#if failed}
        <div role="alert" class="ui:bg-muted grid gap-3 rounded-lg p-3 text-sm">
          <p>{$t('live_training.roster.error')}</p>
          <Button variant="outline" size="sm" onclick={onRefreshSchedule}>{$t('live_training.refresh')}</Button>
        </div>
      {:else if !roster}
        <div role="status" aria-label={$t('live_training.roster.loading')} class="grid gap-2">
          {#each [0, 1, 2] as index (index)}
            <Skeleton class="h-16 w-full rounded-lg" />
          {/each}
        </div>
      {:else}
        {#if roster.counts}
          <div class="flex flex-wrap gap-1.5" data-testid="live-training-roster-counts">
            <Badge variant="success">{$t('live_training.rsvp.attending_count', { count: roster.counts.attending })}</Badge>
            <Badge variant="info">{$t('live_training.rsvp.waiting_count', { count: roster.counts.waiting })}</Badge>
            <Badge variant="outline">{$t('live_training.rsvp.unable_count', { count: roster.counts.unable })}</Badge>
            <Badge variant="secondary">{$t('live_training.rsvp.no_response_count', { count: roster.counts.noResponse })}</Badge>
          </div>
        {/if}
        <div role="status" class="ui:text-muted-foreground space-y-1 text-xs">
          <p>{$t('live_training.roster.result_count', { count: visibleRows.length, total: roster.rows.length })}</p>
          {#if roster.truncated}
            <p>{$t('live_training.roster.cap', { limit: roster.limit })}</p>
          {/if}
        </div>
        {#if visibleRows.length === 0}
          <p class="ui:text-muted-foreground rounded-lg border p-4 text-sm">
            {roster.rows.length === 0 ? $t('live_training.roster.empty') : $t('live_training.roster.no_matches')}
          </p>
        {:else}
          <ul class="ui:divide-border divide-y rounded-lg border">
            {#each visibleRows as row (row.employeeCode)}
              <li class="grid min-w-0 gap-2 p-3">
                <div class="min-w-0 space-y-1">
                  <p class="text-sm font-medium break-words">{row.name}</p>
                  <p class="ui:text-muted-foreground text-xs break-words">{row.employeeCode}</p>
                </div>
                <Badge variant={row.status === 'attending' ? 'success' : row.status === 'waiting' ? 'info' : row.status === 'unable' ? 'warning' : 'secondary'}>
                  {$t(statusLabels[row.status])}
                </Badge>
              </li>
            {/each}
          </ul>
        {/if}
      {/if}
    </div>
  </Sheet.Content>
</Sheet.Root>
