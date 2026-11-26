<script module lang="ts">
  import { browser } from '$app/environment';
  import { readable } from 'svelte/store';
  import { getVietnamDate } from '$features/lms/utils/learning-agenda';

  const today = readable(getVietnamDate(new Date()), (set) => {
    const refresh = () => set(getVietnamDate(new Date()));
    refresh();
    if (!browser) return;

    const timer = setInterval(refresh, 60_000);
    return () => clearInterval(timer);
  });
</script>

<script lang="ts">
  import type { TCourseQuickReference } from '@cio/utils/validation/course';
  import type { Snippet } from 'svelte';
  import Bookmark from '@lucide/svelte/icons/bookmark';
  import { Button } from '@cio/ui/base/button';
  import { locale, supportedLocale, t } from '$lib/utils/functions/translations';
  import type { QuickReferenceLearner } from '../utils/types';

  let {
    card,
    review,
    courseTitle,
    showReviewDetails = false,
    expanded = false,
    testId = 'course-quick-reference',
    favoriteSaved,
    favoritePending = false,
    favoriteDisabled = false,
    favoriteError = false,
    onToggleFavorite,
    children
  }: {
    card: TCourseQuickReference;
    review: Pick<QuickReferenceLearner, 'publishedAt' | 'reviewedAt' | 'reviewDueDate'>;
    courseTitle?: string;
    showReviewDetails?: boolean;
    expanded?: boolean;
    testId?: string;
    favoriteSaved?: boolean;
    favoritePending?: boolean;
    favoriteDisabled?: boolean;
    favoriteError?: boolean;
    onToggleFavorite?: () => void;
    children?: Snippet;
  } = $props();

  const dueState = $derived(
    !review.reviewDueDate
      ? 'review_unscheduled'
      : review.reviewDueDate < $today
        ? 'review_overdue'
        : review.reviewDueDate === $today
          ? 'review_due_today'
          : 'review_upcoming'
  );
  const dateFormatter = $derived(
    new Intl.DateTimeFormat(supportedLocale($locale), { dateStyle: 'medium', timeZone: 'UTC' })
  );

  function formatDate(date: string) {
    return dateFormatter.format(new Date(`${date}T00:00:00Z`));
  }
</script>

<section
  class="ui:bg-card ui:border-border relative mb-5 min-w-0 rounded-xl border p-4 sm:p-5"
  aria-label={courseTitle === undefined ? $t('quick_reference.title') : card.title}
  data-testid={testId}
>
  {#if favoriteSaved !== undefined && onToggleFavorite}
    <div class="absolute top-4 right-4 sm:top-5 sm:right-5">
      <Button
        type="button"
        variant="secondary"
        size="icon"
        class="min-h-11 min-w-11"
        aria-label={$t('quick_reference.favorite_save')}
        title={$t(favoriteSaved ? 'quick_reference.favorite_remove' : 'quick_reference.favorite_save')}
        aria-pressed={favoriteSaved}
        disabled={favoriteDisabled || favoritePending}
        loading={favoritePending}
        testId="quick-reference-favorite"
        onclick={onToggleFavorite}
      >
        <Bookmark class={favoriteSaved ? 'ui:text-primary fill-current' : ''} aria-hidden="true" />
      </Button>
      <span class="sr-only" role="status">
        {$t(favoriteSaved ? 'quick_reference.favorite_saved' : 'quick_reference.favorite_not_saved')}
      </span>
    </div>
  {/if}
  <details open={expanded}>
    <summary
      class="ui:focus-visible:ring-ring min-h-11 cursor-pointer rounded-md py-2 text-sm font-semibold break-words focus-visible:ring-2 focus-visible:outline-none"
      class:pr-14={favoriteSaved !== undefined && !!onToggleFavorite}
    >
      {#if courseTitle === undefined}
        {$t('quick_reference.title')}
        <span class="ui:text-muted-foreground ml-1 break-words font-normal">{card.title}</span>
      {:else}
        <span>{card.title}</span>
        <span class="ui:text-muted-foreground mt-1 block text-xs font-normal break-words">{courseTitle}</span>
      {/if}
      <span class="ui:text-muted-foreground mt-2 block text-xs font-normal" data-testid="quick-reference-reviewed-date">
        {#if review.reviewedAt}
          {$t('quick_reference.last_reviewed', { date: formatDate(getVietnamDate(new Date(review.reviewedAt))) })}
        {:else}
          {$t('quick_reference.no_review_record')}
        {/if}
      </span>
      {#if showReviewDetails}
        {#if review.publishedAt}
          <span class="ui:text-muted-foreground mt-1 block text-xs font-normal">
            {$t('quick_reference.published_date', { date: formatDate(getVietnamDate(new Date(review.publishedAt))) })}
          </span>
        {/if}
        <span class="mt-1 block text-xs font-medium" data-testid="quick-reference-review-due-state">
          {$t(`quick_reference.${dueState}`)}
          {#if review.reviewDueDate}
            · {formatDate(review.reviewDueDate)}
          {/if}
        </span>
      {:else if dueState === 'review_overdue'}
        <span class="ui:bg-muted mt-2 block rounded-md px-2 py-1.5 text-xs font-normal" data-testid="quick-reference-overdue">
          {$t('quick_reference.overdue_caution')}
        </span>
      {/if}
    </summary>
    <div class="mt-4 grid min-w-0 gap-3">
      {#if card.context}
        <p class="ui:text-muted-foreground text-sm break-words whitespace-pre-wrap">{card.context}</p>
      {/if}
      <ol class="min-w-0 list-decimal space-y-3 pl-5 text-sm">
        {#each card.steps as step, index (index)}
          <li class="break-words whitespace-pre-wrap">{step}</li>
        {/each}
      </ol>
      {@render children?.()}
    </div>
  </details>
  {#if favoriteError}
    <p class="ui:text-danger-foreground mt-3 text-sm" role="alert">{$t('quick_reference.favorite_error')}</p>
  {/if}
</section>
