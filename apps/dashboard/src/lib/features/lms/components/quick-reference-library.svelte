<script lang="ts">
  import { onMount } from 'svelte';
  import { Button } from '@cio/ui/base/button';
  import { InputField } from '@cio/ui/custom/input-field';
  import { Spinner } from '@cio/ui/base/spinner';
  import Bookmark from '@lucide/svelte/icons/bookmark';
  import QuickReferenceCard from '$features/course/components/quick-reference-card.svelte';
  import { t } from '$lib/utils/functions/translations';
  import { QuickReferenceLibraryApi } from '../api/quick-reference-library.svelte';

  const api = new QuickReferenceLibraryApi();
  let search = $state('');

  function fold(value: string) {
    return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd');
  }

  const terms = $derived(fold(search).trim().split(/\s+/).filter(Boolean));
  const visibleCards = $derived(
    (api.library?.items ?? []).filter(({ courseTitle, card }) => {
      const text = fold([card.title, courseTitle, card.context ?? '', ...card.steps].join(' '));
      return terms.every((term) => text.includes(term));
    })
  );

  onMount(() => {
    void api.load();
    return () => api.cancel();
  });
</script>

<div class="mx-auto w-full max-w-3xl min-w-0" data-testid="quick-reference-library" aria-busy={api.isLoading}>
  <div class="mb-2 flex flex-col gap-2 lg:flex-row lg:items-end">
    <InputField
      name="quick-reference-search"
      label={$t('quick_reference.library_search')}
      bind:value={search}
      className="min-w-0 flex-1 gap-1 sm:gap-3"
      inputClassName="min-h-11"
      autoComplete={false}
      testId="quick-reference-search"
    />
    <div class="flex min-w-0 flex-wrap gap-1 sm:gap-2">
      <Button
        variant="outline"
        size="sm"
        class="min-h-11 px-2 sm:px-3"
        disabled={!search}
        onclick={() => (search = '')}
        testId="quick-reference-clear"
      >
        {$t('quick_reference.library_clear')}
      </Button>
      <Button
        variant="outline"
        size="sm"
        class="min-h-11 px-2 sm:px-3"
        disabled={api.isLoading || !!api.favorite.pendingCourseId}
        onclick={() => api.load()}
        testId="quick-reference-refresh"
      >
        {$t('quick_reference.library_refresh')}
      </Button>
      <Button
        variant={api.savedOnly ? 'ghost' : 'secondary'}
        size="sm"
        class="min-h-11 px-2 sm:px-3"
        aria-pressed={!api.savedOnly}
        disabled={api.isLoading || !!api.favorite.pendingCourseId}
        testId="quick-reference-filter-all"
        onclick={() => api.load(false)}
      >
        {$t('quick_reference.library_all')}
      </Button>
      <Button
        variant={api.savedOnly ? 'secondary' : 'ghost'}
        size="sm"
        class="min-h-11 px-2 sm:px-3"
        aria-pressed={api.savedOnly}
        disabled={api.isLoading || !!api.favorite.pendingCourseId}
        testId="quick-reference-filter-saved"
        onclick={() => api.load(true)}
      >
        <Bookmark aria-hidden="true" />{$t('quick_reference.favorite_saved')}
      </Button>
    </div>
  </div>
  <span class="sr-only" role="status">
    {#if api.favoriteFeedback}{$t(`quick_reference.${api.favoriteFeedback}`)}{/if}
  </span>

  {#if api.loadFailed}
    <div class="ui:border-border flex flex-wrap items-center gap-3 rounded-xl border p-4">
      <p role="alert" class="ui:text-muted-foreground text-sm">{$t('quick_reference.load_error')}</p>
      <Button variant="outline" class="min-h-11" onclick={() => api.load()}>{$t('quick_reference.retry')}</Button>
    </div>
  {:else if api.library === null}
    <div role="status" class="ui:text-muted-foreground flex items-center gap-2 py-5 text-sm">
      <Spinner />{$t('quick_reference.loading')}
    </div>
  {:else}
    {#if api.library.limited}
      <p role="status" class="ui:bg-muted/40 mb-4 rounded-lg p-3 text-sm">
        {$t(api.savedOnly ? 'quick_reference.library_saved_limited' : 'quick_reference.library_limited')}
      </p>
    {/if}
    {#if !api.library.items.length}
      <p role="status" class="ui:text-muted-foreground rounded-xl border border-dashed p-4 text-sm" data-testid="quick-reference-library-empty">
        {$t(api.savedOnly ? 'quick_reference.library_saved_empty' : 'quick_reference.library_empty')}
      </p>
    {:else if !visibleCards.length}
      <p role="status" class="ui:text-muted-foreground rounded-xl border border-dashed p-4 text-sm" data-testid="quick-reference-library-no-results">
        {$t('quick_reference.library_no_results')}
      </p>
    {:else}
      <p role="status" class="ui:text-muted-foreground mb-2 text-sm sm:mb-3">
        {$t('quick_reference.library_count', { count: visibleCards.length })}
      </p>
      {#each visibleCards as item (item.courseId)}
        <QuickReferenceCard
          card={item.card}
          review={item}
          courseTitle={item.courseTitle}
          testId="quick-reference-library-card"
          favoriteSaved={item.saved}
          favoritePending={api.favorite.pendingCourseId === item.courseId}
          favoriteDisabled={!!api.favorite.pendingCourseId}
          favoriteError={api.favorite.failedCourseId === item.courseId}
          onToggleFavorite={() => api.toggleFavorite(item.courseId)}
        />
      {/each}
    {/if}
  {/if}
</div>
