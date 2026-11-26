<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { Button } from '@cio/ui/base/button';
  import Bookmark from '@lucide/svelte/icons/bookmark';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import { t } from '$lib/utils/functions/translations';
  import { LearnerCollectionsApi } from '../api/collections.svelte';

  let { catalogSearch = '' }: { catalogSearch?: string } = $props();
  const api = new LearnerCollectionsApi();
  let savedOnly = $state(false);
  let scopeButton = $state<HTMLElement | null>(null);
  const expandedIds = new SvelteSet<string>();
  const canSave = $derived(api.collections.some((collection) => collection.canSave));
  const visibleCollections = $derived(
    savedOnly && canSave ? api.collections.filter((collection) => collection.saved) : api.collections
  );

  function toggleExpanded(collectionId: string) {
    if (expandedIds.has(collectionId)) expandedIds.delete(collectionId);
    else expandedIds.add(collectionId);
  }

  async function toggleSaved(collectionId: string, saved: boolean, event: MouseEvent) {
    if (api.isLoading) return;

    const wasFocused = document.activeElement === event.currentTarget;
    await api.setSaved(collectionId, !saved);
    await tick();
    if (
      wasFocused &&
      document.activeElement === document.body &&
      !visibleCollections.some(({ id }) => id === collectionId)
    ) {
      scopeButton?.focus();
    }
  }

  onMount(() => {
    void api.load();
    function refreshOnVisible() {
      if (document.visibilityState === 'visible') void api.load();
    }
    document.addEventListener('visibilitychange', refreshOnVisible);
    window.addEventListener('focus', refreshOnVisible);
    return () => {
      document.removeEventListener('visibilitychange', refreshOnVisible);
      window.removeEventListener('focus', refreshOnVisible);
      api.cancel();
    };
  });
</script>

{#if api.failed}
  <div class="mb-4 flex flex-wrap items-center gap-2" role="status">
    <p class="ui:text-muted-foreground text-sm">{$t('training_collections.load_error')}</p>
    <Button size="sm" variant="outline" class="min-h-11" onclick={() => api.load()}>
      {$t('training_collections.retry')}
    </Button>
  </div>
{:else if api.collections.length}
  <section
    class="mb-6 min-w-0"
    aria-label={$t('training_collections.title')}
    aria-busy={api.isLoading}
    data-testid="learner-collections"
  >
    <div class="mb-1 flex flex-wrap items-center justify-between gap-x-4">
      <h2 class="text-base font-semibold">
        {$t(savedOnly && canSave ? 'training_collections.learner_scope_saved' : 'training_collections.title')}
      </h2>
      {#if canSave}
        <Button
          size="sm"
          variant="link"
          class="min-h-11 max-w-full hover:underline"
          bind:ref={scopeButton}
          testId="collections-scope"
          onclick={() => (savedOnly = !savedOnly)}
        >
          {$t(savedOnly ? 'training_collections.learner_scope_all' : 'training_collections.learner_scope_saved')}
        </Button>
      {/if}
    </div>
    {#if api.saveFailed}
      <p class="ui:text-danger-foreground text-sm" role="alert">{$t('training_collections.learner_save_error')}</p>
    {/if}
    {#if visibleCollections.length}
      <ul class="ui:divide-border ui:border-border divide-y border-y">
        {#each visibleCollections as collection (collection.id)}
          {@const expanded = expandedIds.has(collection.id)}
          <li class="min-w-0" data-testid="learner-collection">
            <div class="flex min-w-0 items-center gap-2 py-1.5">
              <button
                type="button"
                class="ui:hover:bg-muted ui:focus-visible:ring-ring flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-2 text-left focus-visible:ring-2 focus-visible:outline-none"
                aria-expanded={expanded}
                aria-controls={`collection-courses-${collection.id}`}
                data-testid="collection-expand"
                onclick={() => toggleExpanded(collection.id)}
              >
                <span class="grid min-w-0 gap-0.5">
                  <span class="wrap-anywhere text-sm font-medium">{collection.title}</span>
                  <span class="ui:text-muted-foreground text-xs">
                    {$t('training_collections.learner_course_count', { count: collection.courses.length })}
                  </span>
                </span>
                <ChevronDown
                  class={`ui:text-muted-foreground size-4 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
              {#if collection.canSave}
                <Button
                  size="sm"
                  class="min-h-11 w-24 aria-disabled:opacity-60"
                  variant="ghost"
                  aria-pressed={collection.saved}
                  aria-label={$t('training_collections.learner_save_label', { title: collection.title })}
                  aria-disabled={api.isLoading}
                  aria-busy={api.pendingCollectionId === collection.id}
                  testId="collection-save-toggle"
                  onclick={(event) => toggleSaved(collection.id, collection.saved, event)}
                >
                  {#if api.pendingCollectionId === collection.id}
                    <LoaderCircle class="animate-spin" aria-hidden="true" />
                  {:else}
                    <Bookmark class={collection.saved ? 'fill-current' : ''} aria-hidden="true" />
                  {/if}
                  {$t(collection.saved ? 'training_collections.learner_saved' : 'training_collections.learner_save_short')}
                </Button>
              {/if}
            </div>
            <div id={`collection-courses-${collection.id}`} hidden={!expanded} class="px-2 pb-3">
              {#if collection.description}
                <p class="ui:text-muted-foreground mb-2 wrap-anywhere text-sm whitespace-pre-wrap">
                  {collection.description}
                </p>
              {/if}
              <ul class="grid gap-0.5">
                {#each collection.courses as course (course.id)}
                  <li class="min-w-0">
                    <a
                      href={`/lms/explore/${course.id}${catalogSearch}`}
                      class="ui:text-primary ui:focus-visible:ring-ring block min-h-11 rounded py-3 wrap-anywhere text-sm underline underline-offset-2 focus-visible:ring-2 focus-visible:outline-none"
                      data-testid="collection-course-link">{course.title}</a
                    >
                  </li>
                {/each}
              </ul>
            </div>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="ui:text-muted-foreground ui:border-border border-y px-2 py-4 text-sm" role="status" data-testid="collections-saved-empty">
        {$t('training_collections.learner_saved_empty')}
      </p>
    {/if}
  </section>
{/if}
