<script lang="ts">
  import { invalidateAll } from '$app/navigation';
  import { Button } from '@cio/ui/base/button';
  import * as Page from '@cio/ui/base/page';
  import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
  import { locale, supportedLocale, t } from '$lib/utils/functions/translations';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();
  const filters = ['work', 'overdue', 'unscheduled', 'all'] as const;
  const formatter = $derived(
    new Intl.DateTimeFormat(supportedLocale($locale), { dateStyle: 'medium', timeZone: 'UTC' })
  );
  let retrying = $state(false);

  function queueHref(filter: (typeof filters)[number], page = 1) {
    return `/courses/quick-reference-review?filter=${filter}&page=${page}`;
  }

  async function retry() {
    retrying = true;
    try {
      await invalidateAll();
    } finally {
      retrying = false;
    }
  }
</script>

<svelte:head>
  <title>{$t('quick_reference_review.title')} · MP Learning</title>
</svelte:head>

<Page.Root class="w-full min-w-0 gap-4 pb-8">
  <Page.Header>
    <Page.HeaderContent>
      <a href="/courses" class="ui:text-muted-foreground ui:hover:text-foreground mb-1 flex w-fit items-center gap-2 text-sm">
        <ArrowLeftIcon class="size-4" />
        {$t('org_navigation.courses')}
      </a>
      <Page.Title>{$t('quick_reference_review.title')}</Page.Title>
      <Page.Subtitle>{$t('quick_reference_review.purpose')}</Page.Subtitle>
    </Page.HeaderContent>
  </Page.Header>
  <Page.Body>
    {#snippet child()}
      <div class="grid gap-2">
      <nav aria-label={$t('quick_reference_review.filter_label')} class="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {#each filters as filter (filter)}
          <Button
            variant={data.filter === filter ? 'default' : 'outline'}
            size="sm"
            class="min-h-10"
            href={queueHref(filter)}
            aria-current={data.filter === filter ? 'page' : undefined}
            testId={`quick-reference-review-filter-${filter}`}
          >
            {$t(`quick_reference_review.filter_${filter}`)}
          </Button>
        {/each}
      </nav>
      <p class="ui:text-muted-foreground text-xs">{$t('quick_reference_review.window')}</p>
      </div>
      {#if !data.queue}
        <div role="alert" class="ui:border-border grid gap-3 rounded-lg border p-4">
          <p>{$t('quick_reference_review.load_error')}</p>
          <Button variant="outline" class="w-fit" disabled={retrying} onclick={retry}>
            {$t('quick_reference.retry')}
          </Button>
        </div>
      {:else if !data.queue.items.length}
        <p role="status" class="ui:text-muted-foreground ui:border-border rounded-lg border p-4 text-sm">
          {$t('quick_reference_review.empty')}
        </p>
      {:else}
        <ul class="ui:border-border ui:divide-border divide-y rounded-lg border" data-testid="quick-reference-review-queue">
          {#each data.queue.items as item (item.courseId)}
            <li class="grid min-w-0 gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(9rem,auto)_auto] sm:items-center sm:gap-4 sm:p-4" data-testid="quick-reference-review-row">
              <div class="min-w-0 break-words">
                <h2 class="text-sm font-semibold">{item.title}</h2>
                <p class="ui:text-muted-foreground text-xs">{item.courseTitle}</p>
              </div>
              <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm sm:flex-col sm:items-start">
                <span class={item.status === 'overdue' ? 'ui:text-destructive font-medium' : 'font-medium'} data-testid="quick-reference-review-status">
                  {$t(`quick_reference_review.status_${item.status}`)}
                </span>
                {#if item.reviewDueDate}
                  <time class="ui:text-muted-foreground text-xs" datetime={item.reviewDueDate}>
                    {formatter.format(new Date(`${item.reviewDueDate}T00:00:00Z`))}
                  </time>
                {/if}
              </div>
              <a class="ui:text-primary w-fit py-1 text-sm font-medium underline-offset-4 hover:underline focus-visible:underline" href={`/courses/${item.courseId}/settings#quick-reference`}>
                {$t('quick_reference_review.open')}
              </a>
            </li>
          {/each}
        </ul>
      {/if}
      {#if data.queue && (data.page > 1 || data.queue.hasMore)}
        <nav aria-label={$t('quick_reference_review.pagination')} class="mt-4 flex items-center justify-between gap-2">
          {#if data.page > 1}
            <Button variant="outline" size="sm" href={queueHref(data.filter, data.page - 1)}>
              {$t('training_collections.previous')}
            </Button>
          {/if}
          <span class="ui:text-muted-foreground text-sm">{$t('quick_reference_review.page', { page: data.page })}</span>
          {#if data.queue.hasMore}
            <Button variant="outline" size="sm" href={queueHref(data.filter, data.page + 1)}>
              {$t('training_collections.next')}
            </Button>
          {/if}
        </nav>
      {/if}
    {/snippet}
  </Page.Body>
</Page.Root>
