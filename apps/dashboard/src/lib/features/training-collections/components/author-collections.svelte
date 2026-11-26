<script lang="ts">
  import { onMount } from 'svelte';
  import { Button } from '@cio/ui/base/button';
  import { Badge } from '@cio/ui/base/badge';
  import { Input } from '@cio/ui/base/input';
  import { Textarea } from '@cio/ui/base/textarea';
  import * as Field from '@cio/ui/base/field';
  import { UnsavedChanges } from '$features/ui';
  import { t } from '$lib/utils/functions/translations';
  import { AuthorCollectionsApi } from '../api/collections.svelte';
  import CollectionCoursePicker from './collection-course-picker.svelte';

  const api = new AuthorCollectionsApi();
  let expanded = $state(false);

  onMount(() => {
    void api.load();
    return () => api.cancel();
  });
</script>

{#if api.loadState === 'ready' || api.loadState === 'error'}
  <section class="ui:bg-card ui:border-border grid min-w-0 gap-3 rounded-xl border p-4" data-testid="collection-author">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="min-w-0 flex-1">
        <h2 class="text-base font-semibold">{$t('training_collections.title')}</h2>
        <p class="ui:text-muted-foreground text-sm">{$t('training_collections.author_hint')}</p>
      </div>
      <Button variant="outline" size="sm" aria-expanded={expanded} testId="collection-author-toggle" onclick={() => (expanded = !expanded)}>
        {$t(expanded ? 'training_collections.hide' : 'training_collections.manage')}
      </Button>
    </div>
    {#if expanded}
      {#if api.loadState === 'error'}
        <p role="alert" class="ui:text-destructive text-sm">{$t('training_collections.load_error')}</p>
        <Button variant="outline" size="sm" onclick={() => api.load()}>{$t('training_collections.retry')}</Button>
      {:else}
        <UnsavedChanges hasUnsavedChanges={api.editing && api.dirty} />
        <div class="flex flex-wrap items-center gap-2">
          <Button size="sm" testId="collection-create" disabled={api.editing || api.atLimit || api.isLoading} onclick={() => api.edit(null)}>{$t('training_collections.create')}</Button>
          <Button variant="outline" size="sm" disabled={api.editing || api.isLoading} onclick={() => api.load()}>{$t('training_collections.refresh')}</Button>
          {#if api.atLimit}<p class="ui:text-muted-foreground text-sm">{$t('training_collections.limit')}</p>{/if}
        </div>
        {#if !api.collections.length}
          <p class="ui:text-muted-foreground text-sm">{$t('training_collections.empty')}</p>
        {:else}
          <ul class="grid gap-2 sm:grid-cols-2">
            {#each api.collections as collection (collection.id)}
              <li class="ui:border-border flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border p-3" data-testid="collection-author-item">
                <div class="min-w-0 flex-1">
                  <p class="wrap-anywhere text-sm font-medium">{collection.title}</p>
                  <Badge variant="secondary">{$t(collection.published ? 'training_collections.published' : 'training_collections.draft')}</Badge>
                </div>
                <Button size="sm" variant="outline" testId="collection-edit" disabled={api.editing || api.isLoading} onclick={() => api.edit(collection)}>{$t('training_collections.edit')}</Button>
              </li>
            {/each}
          </ul>
        {/if}
        {#if api.editing}
          <div class="ui:border-border grid min-w-0 gap-4 rounded-lg border p-3 sm:p-4" data-testid="collection-editor">
            <h3 class="font-semibold">{$t(api.selected ? 'training_collections.edit' : 'training_collections.create')}</h3>
            <Field.Group>
              <Field.Field>
                <Field.Label for="collection-title" required>{$t('training_collections.name')}</Field.Label>
                <Input id="collection-title" data-testid="collection-title" bind:value={api.form.title} maxlength={120} disabled={api.isLoading} />
              </Field.Field>
              <Field.Field>
                <Field.Label for="collection-description">{$t('training_collections.description')}</Field.Label>
                <Textarea id="collection-description" data-testid="collection-description" bind:value={api.form.description} maxlength={500} rows={3} disabled={api.isLoading} />
              </Field.Field>
              <Field.Set>
                <Field.Legend>{$t('training_collections.ordered_courses')}</Field.Legend>
                <Field.Description>{$t('training_collections.picker_hint')}</Field.Description>
                <ol class="grid gap-2" data-testid="collection-selected-courses">
                  {#each api.form.courses as course, index (course.id)}
                    <li class="ui:border-border grid min-w-0 gap-2 rounded-lg border p-3" data-testid="collection-selected-course">
                      <p class="wrap-anywhere text-sm font-medium">{index + 1}. {course.title}</p>
                      {#if !course.eligible}<p class="ui:text-destructive text-sm">{$t('training_collections.ineligible')}</p>{/if}
                      <div class="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" testId="collection-move-up" disabled={api.isLoading || index === 0} onclick={() => api.move(index, -1)}>{$t('training_collections.up')}</Button>
                        <Button size="sm" variant="outline" testId="collection-move-down" disabled={api.isLoading || index === api.form.courses.length - 1} onclick={() => api.move(index, 1)}>{$t('training_collections.down')}</Button>
                        <Button size="sm" variant="outline" testId="collection-remove" disabled={api.isLoading} onclick={() => api.remove(index)}>{$t('training_collections.remove')}</Button>
                      </div>
                    </li>
                  {/each}
                </ol>
                <CollectionCoursePicker author={api} />
              </Field.Set>
            </Field.Group>
            {#if !api.valid}<p class="ui:text-muted-foreground text-sm">{$t('training_collections.invalid')}</p>{/if}
            {#if api.message}
              <p role={['save_error', 'conflict', 'limit', 'invalid'].includes(api.message) ? 'alert' : 'status'} class="text-sm" data-testid="collection-message">{$t(`training_collections.${api.message}`)}</p>
            {/if}
            <div class="flex flex-wrap gap-2">
              <Button variant="secondary" testId="collection-save" disabled={api.isLoading || !api.valid || !api.dirty || api.message === 'conflict'} onclick={() => api.update('save')}>
                {$t(api.selected?.published ? 'training_collections.save_changes' : 'training_collections.save_draft')}
              </Button>
              {#if api.selected && !api.selected.published}
                <Button testId="collection-publish" disabled={api.isLoading || !api.valid || api.message === 'conflict'} onclick={() => api.update('publish')}>{$t('training_collections.publish')}</Button>
              {:else if api.selected?.published}
                <Button variant="outline" testId="collection-unpublish" disabled={api.isLoading || api.dirty || api.message === 'conflict'} onclick={() => api.update('unpublish')}>{$t('training_collections.unpublish')}</Button>
              {/if}
              {#if api.message === 'conflict' || api.message === 'limit' || api.message === 'save_error'}
                <Button variant="outline" disabled={api.isLoading} onclick={() => api.load(api.selected?.id)}>{$t('training_collections.reload_discard')}</Button>
              {/if}
              <Button variant="outline" testId="collection-close" disabled={api.isLoading} onclick={() => api.close()}>{$t(api.dirty ? 'training_collections.discard' : 'training_collections.close')}</Button>
            </div>
          </div>
        {/if}
      {/if}
    {/if}
  </section>
{/if}
