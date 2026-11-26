<script lang="ts">
  import { untrack } from 'svelte';
  import { Button } from '@cio/ui/base/button';
  import { Badge } from '@cio/ui/base/badge';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
  import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
  import MessageSquareQuoteIcon from '@lucide/svelte/icons/message-square-quote';
  import { currentOrg } from '$lib/utils/store/org';
  import { profile } from '$lib/utils/store/user';
  import { locale, t } from '$lib/utils/functions/translations';
  import { CoachingFeedbackApi } from '../api/coaching-feedback.svelte';

  const api = new CoachingFeedbackApi();
  const activeScope = $derived(api.organizationId === $currentOrg.id && api.profileId === $profile.id);
  const data = $derived(activeScope ? api.data : null);
  const dateFormatter = $derived(
    new Intl.DateTimeFormat($locale || 'vi', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Ho_Chi_Minh'
    })
  );

  $effect(() => {
    const organizationId = $currentOrg.id;
    const profileId = $profile.id;
    untrack(() => api.loadScope(organizationId, profileId));
    return () => api.cancel();
  });
</script>

<div class="mx-auto flex w-full max-w-4xl min-w-0 flex-col gap-5 pt-2 pb-10" data-testid="coaching-feedback-inbox">
  <Button href="/lms/practice" variant="ghost" size="sm" class="min-h-10 self-start">
    <ArrowLeftIcon aria-hidden="true" />
    {$t('practice.call.back_to_catalog')}
  </Button>

  <header class="flex min-w-0 items-start gap-3">
    <div class="ui:bg-primary/10 ui:text-primary flex size-12 shrink-0 items-center justify-center rounded-2xl">
      <MessageSquareQuoteIcon class="size-6" aria-hidden="true" />
    </div>
    <div class="min-w-0">
      <h1 class="text-xl font-semibold sm:text-2xl">{$t('practice.coaching_feedback.title')}</h1>
      <p class="ui:text-muted-foreground mt-1 text-sm leading-relaxed">{$t('practice.coaching_feedback.subtitle')}</p>
    </div>
  </header>

  <section
    class="ui:bg-card min-w-0 overflow-hidden rounded-2xl border"
    aria-busy={!data && !(activeScope && api.failed)}
  >
    {#if activeScope && api.failed}
      <div class="flex flex-wrap items-center justify-between gap-3 p-5" role="alert">
        <p class="text-sm">{$t('practice.coaching_feedback.error')}</p>
        <Button variant="outline" size="sm" class="min-h-11" onclick={() => api.loadPage()}>
          {$t('mp_workspace.retry')}
        </Button>
      </div>
    {:else if !data}
      <div class="space-y-3 p-4" role="status" aria-label={$t('practice.coaching_feedback.loading')}>
        {#each [0, 1, 2] as index (index)}
          <Skeleton class="h-28 w-full rounded-xl sm:h-24" />
        {/each}
      </div>
    {:else if data.calls.length === 0}
      <div class="grid justify-items-center gap-3 px-5 py-12 text-center" role="status">
        <MessageSquareQuoteIcon class="ui:text-muted-foreground size-9" aria-hidden="true" />
        <h2 class="font-semibold">{$t('practice.coaching_feedback.empty_title')}</h2>
        <p class="ui:text-muted-foreground max-w-sm text-sm">{$t('practice.coaching_feedback.empty_description')}</p>
      </div>
    {:else}
      <div class="ui:bg-muted/30 flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5">
        <h2 class="text-sm font-semibold">{$t('practice.coaching_feedback.reviewed_count', { count: data.total })}</h2>
        <span class="ui:text-muted-foreground text-xs">{$t('practice.coaching_feedback.newest_first')}</span>
      </div>
      <ul class="divide-y" data-testid="coaching-feedback-list">
        {#each data.calls as call (call.id)}
          <li
            class="flex min-w-0 flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
            data-testid="coaching-feedback-row"
          >
            <div class="min-w-0 flex-1 space-y-2">
              <h3 class="font-medium break-words">{call.scenarioTitle}</h3>
              {#if call.reviewedAt}
                <p class="ui:text-muted-foreground text-xs">
                  {$t('practice.coaching_feedback.review_date')}
                  ·
                  <time datetime={new Date(call.reviewedAt).toISOString()}>
                    {dateFormatter.format(new Date(call.reviewedAt))}
                  </time>
                </p>
              {/if}
              <div class="flex flex-wrap items-center gap-2">
                <Badge
                  variant={call.seen ? 'secondary' : 'default'}
                  data-testid="coaching-feedback-seen-state"
                  data-seen={String(call.seen)}
                >
                  {$t(call.seen ? 'practice.coaching_feedback.seen' : 'practice.coaching_feedback.fresh')}
                </Badge>
                <span class="ui:text-muted-foreground text-sm tabular-nums">
                  {call.reviewScore === null
                    ? $t('practice.coaching_feedback.no_score')
                    : $t('practice.coaching_feedback.score', { score: call.reviewScore })}
                </span>
              </div>
            </div>
            <Button
              href={`/lms/practice/calls/${call.id}?from=coaching-feedback`}
              variant="outline"
              size="sm"
              class="min-h-11 w-full shrink-0 sm:w-auto"
              aria-label={$t('practice.coaching_feedback.open_named', { scenario: call.scenarioTitle })}
              testId="coaching-feedback-open"
            >
              {$t('practice.coaching_feedback.open')}
              <ArrowRightIcon aria-hidden="true" />
            </Button>
          </li>
        {/each}
      </ul>
      {#if data.totalPages > 1}
        <nav
          class="flex flex-wrap items-center justify-between gap-2 border-t p-4"
          aria-label={$t('practice.coaching_feedback.pagination')}
        >
          <Button
            variant="outline"
            size="sm"
            class="min-h-11"
            disabled={data.page === 1}
            onclick={() => api.loadPage(api.page - 1)}
            testId="coaching-feedback-previous"
          >
            {$t('practice.coaching_feedback.previous')}
          </Button>
          <span class="ui:text-muted-foreground text-sm tabular-nums" aria-live="polite">
            {$t('practice.coaching_feedback.page', { page: data.page, total: data.totalPages })}
          </span>
          <Button
            variant="outline"
            size="sm"
            class="min-h-11"
            disabled={data.page === data.totalPages}
            onclick={() => api.loadPage(api.page + 1)}
            testId="coaching-feedback-next"
          >
            {$t('practice.coaching_feedback.next')}
          </Button>
        </nav>
      {/if}
    {/if}
  </section>
</div>
