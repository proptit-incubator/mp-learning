<script lang="ts">
  import { t } from '$lib/utils/functions/translations';
  import type { PublishedStatusFilter } from '../utils/course-list-filters';

  interface ChipTag {
    id: string;
    name: string;
    slug: string;
  }

  interface Props {
    tagGroups: Array<{ id: string; tags: ChipTag[] }>;
    selectedTags: string[];
    publishedStatus: PublishedStatusFilter;
    onTagSelect: (tagSlug: string | null) => void;
    onStatusSelect: (status: PublishedStatusFilter) => void;
    onReset: () => void;
  }

  let { tagGroups, selectedTags, publishedStatus, onTagSelect, onStatusSelect, onReset }: Props = $props();

  const tags = $derived(tagGroups.flatMap((group) => group.tags));
  const isUnfiltered = $derived(publishedStatus === 'all' && selectedTags.length === 0);
  const statusOptions = $derived<Array<{ value: Exclude<PublishedStatusFilter, 'all'>; label: string }>>([
    { value: 'published', label: $t('widgets.status.published') },
    { value: 'unpublished', label: $t('widgets.filter.unpublished') }
  ]);

  function chipClass(isActive: boolean): string {
    return isActive
      ? 'ui:bg-foreground ui:text-background ui:border-foreground'
      : 'ui:bg-card ui:text-foreground ui:hover:bg-muted';
  }
</script>

{#snippet chip(label: string, isActive: boolean, onclick: () => void)}
  <button
    type="button"
    class="rounded-full border px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors {chipClass(
      isActive
    )}"
    aria-pressed={isActive}
    {onclick}
  >
    {label}
  </button>
{/snippet}

<div class="flex flex-wrap items-center gap-2" data-testid="course-filter-chips">
  {@render chip($t('courses.tag_filters.all'), isUnfiltered, onReset)}

  {#each statusOptions as option (option.value)}
    {@const isActive = publishedStatus === option.value}
    {@render chip(option.label, isActive, () => onStatusSelect(isActive ? 'all' : option.value))}
  {/each}

  {#if tags.length > 0}
    <span class="ui:bg-border mx-1 h-5 w-px" aria-hidden="true"></span>
    {#each tags as tag (tag.id)}
      {@const isActive = selectedTags.length === 1 && selectedTags[0] === tag.slug}
      {@render chip(tag.name, isActive, () => onTagSelect(isActive ? null : tag.slug))}
    {/each}
  {/if}
</div>
