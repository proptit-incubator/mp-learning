<script lang="ts">
  import { onMount } from 'svelte';
  import { Input } from '@cio/ui/base/input';
  import { Button } from '@cio/ui/base/button';
  import { Label } from '@cio/ui/base/label';
  import { t } from '$lib/utils/functions/translations';
  import { DebouncedSearch } from '$lib/utils/functions/debounced-search.svelte';
  import { CollectionPickerApi, type AuthorCollectionsApi } from '../api/collections.svelte';

  let { author }: { author: AuthorCollectionsApi } = $props();
  const api = new CollectionPickerApi();
  const search = new DebouncedSearch({ onApply: (value) => void api.load(value, 1) });

  onMount(() => {
    void api.load();
    return () => {
      search.destroy();
      api.cancel();
    };
  });
</script>

<div class="ui:border-border grid min-w-0 gap-3 rounded-lg border p-3">
  <Label for="collection-course-search">{$t('training_collections.search')}</Label>
  <Input id="collection-course-search" data-testid="collection-course-search" type="search" maxlength={200}
    value={search.draft} oninput={(event) => search.input(event.currentTarget.value)}
    onkeydown={(event) => { if (event.key === 'Enter') search.flush(); }} disabled={author.isLoading} />
  {#if api.failed}
    <p role="alert" class="ui:text-destructive text-sm">{$t('training_collections.load_error')}</p>
    <Button size="sm" variant="outline" onclick={() => api.load()}>{$t('training_collections.retry')}</Button>
  {:else if !api.result || search.draft.trim() !== api.search}
    <p role="status" class="ui:text-muted-foreground text-sm">{$t('training_collections.loading')}</p>
  {:else}
    {#if !api.result.courses.length}
      <p class="ui:text-muted-foreground text-sm">{$t('training_collections.no_courses')}</p>
    {/if}
    <ul class="grid max-h-64 gap-2 overflow-y-auto">
      {#each api.result.courses as course (course.id)}
        {@const added = author.form.courses.some(({ id }) => id === course.id)}
        <li class="flex min-w-0 flex-wrap items-center justify-between gap-2" data-testid="collection-picker-course">
          <span class="min-w-0 flex-1 wrap-anywhere text-sm">{course.title}</span>
          <Button size="sm" variant="outline" testId="collection-course-add" disabled={added || author.atCourseLimit || author.isLoading}
            onclick={() => author.add(course)}>{$t(added ? 'training_collections.added' : 'training_collections.add')}</Button>
        </li>
      {/each}
    </ul>
    {#if api.page > 1 || api.result.hasMore}
      <div class="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" disabled={api.page === 1} onclick={() => api.load(api.search, api.page - 1)}>{$t('training_collections.previous')}</Button>
        <Button size="sm" variant="outline" disabled={!api.result.hasMore} onclick={() => api.load(api.search, api.page + 1)}>{$t('training_collections.next')}</Button>
      </div>
    {/if}
  {/if}
</div>
