<script lang="ts">
  import SearchIcon from '@lucide/svelte/icons/search';
  import XIcon from '@lucide/svelte/icons/x';
  import { Input } from '@cio/ui/base/input';
  import { Button } from '@cio/ui/base/button';
  import { getContentRoute, getCourseContent, getOrderedNavigableContent } from '$features/course/utils/content';
  import type { Course } from '$features/course/utils/types';
  import { normalizeLearningSearch } from '$features/lms/utils/learning-overview';
  import { t } from '$lib/utils/functions/translations';
  import type { Snippet } from 'svelte';
  import ContentRow from './content-row.svelte';

  interface Props {
    course: Course;
    children: Snippet;
  }

  let { course, children }: Props = $props();
  let query = $state('');
  let inputRef = $state<HTMLInputElement | null>(null);
  const terms = $derived(normalizeLearningSearch(query).split(/\s+/).filter(Boolean));
  const matches = $derived(
    terms.length
      ? getOrderedNavigableContent(course).filter((item) => {
          if (item.isUnlocked === false) return false;

          const title = normalizeLearningSearch(item.title);
          return terms.every((term) => title.includes(term));
        })
      : []
  );
  const sections = $derived(getCourseContent(course).sections);

  function clearSearch() {
    query = '';
    inputRef?.focus();
  }
</script>

<div class="mx-auto w-full max-w-xl" role="search" aria-label={$t('course.navItem.lessons.title_search.placeholder')}>
  <div class="flex items-center gap-2">
    <div class="relative min-w-0 flex-1">
      <SearchIcon
        class="ui:text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
        aria-hidden="true"
      />
      <Input
        bind:ref={inputRef}
        bind:value={query}
        type="text"
        role="searchbox"
        inputmode="search"
        autocomplete="off"
        maxlength={120}
        class="min-h-11 ui:pl-9"
        placeholder={$t('course.navItem.lessons.title_search.placeholder')}
        aria-label={$t('course.navItem.lessons.title_search.placeholder')}
        data-testid="course-content-search"
        onkeydown={(event) => {
          if (event.key === 'Escape') clearSearch();
        }}
      />
    </div>
    {#if query}
      <Button
        type="button"
        variant="secondary"
        size="icon"
        class="min-h-11 min-w-11"
        aria-label={$t('common.clear_search')}
        onclick={clearSearch}
        testId="course-content-search-clear"
      >
        <XIcon class="size-4" aria-hidden="true" />
      </Button>
    {/if}
  </div>

  {#if terms.length}
    <div data-testid="course-content-search-results" class="mt-3">
      <p role="status" class={matches.length ? 'sr-only' : 'ui:text-muted-foreground py-4 text-center text-sm'}>
        {matches.length
          ? $t('course.navItem.lessons.title_search.matches', { count: matches.length })
          : $t('course.navItem.lessons.title_search.empty')}
      </p>
      {#if matches.length}
        <ul class="ui:border-border divide-y overflow-hidden rounded-lg border">
          {#each matches as item (`${item.type}-${item.id}`)}
            {@const section = sections.find((section) => section.id === item.sectionId && section.id !== 'ungrouped')}
            {@const locked = item.accessible === false}
            <li class="ui:border-border px-3 py-1">
              {#if section}
                <p class="ui:text-muted-foreground pt-1 text-xs break-words">{section.title}</p>
              {/if}
              <ContentRow
                {item}
                title={item.title}
                href={locked ? '' : getContentRoute(course.id, item)}
                isLocked={locked}
                linkDisabled={locked}
                isComplete={item.isComplete}
                showStatus
                preloadOff
                containerClass="w-full min-w-0"
                rowClass="min-h-11"
                linkClass="flex min-h-11 items-center whitespace-normal break-words"
                titleClass="whitespace-normal break-words"
              >
                {#snippet inline()}
                  {#if locked}
                    <span class="sr-only">{$t('course.navItem.lessons.content_locked_title')}</span>
                  {:else if item.isComplete}
                    <span class="sr-only">{$t('course.navItem.lessons.complete')}</span>
                  {/if}
                {/snippet}
              </ContentRow>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}
</div>

{#if !terms.length}
  {@render children()}
{/if}
