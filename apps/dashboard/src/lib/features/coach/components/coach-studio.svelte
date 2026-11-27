<script lang="ts">
  import { onMount } from 'svelte';
  import * as Field from '@cio/ui/base/field';
  import * as Select from '@cio/ui/base/select';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { InputField } from '@cio/ui/custom/input-field';
  import { TextareaField } from '@cio/ui/custom/textarea-field';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import SparklesIcon from '@lucide/svelte/icons/sparkles';
  import { t } from '$lib/utils/functions/translations';
  import { DebouncedSearch } from '$lib/utils/functions/debounced-search.svelte';
  import { CoachApi } from '../api/coach.svelte';
  import type { CoachCourseOption, CoachStudioState } from '../utils/types';

  const api = new CoachApi();
  const searchApi = new CoachApi();
  let state = $state<CoachStudioState | undefined>();
  let draft = $state<CoachStudioState['draft'] | undefined>();
  let courses = $state<CoachCourseOption[]>([]);
  let titles = $state<Record<string, string>>({});
  let excerpt = $state('');
  let selected = $state('');
  let ready = $state(false);
  let status = $state<'saved' | 'published' | 'failed' | null>(null);
  let searchSequence = 0;

  const courseSearch = new DebouncedSearch({ onApply: () => void searchCourses() });

  onMount(() => {
    void load();
    void searchCourses();
    return () => courseSearch.destroy();
  });

  async function load() {
    const loaded = await api.loadStudio();
    if (loaded) draft = structuredClone(loaded.draft);
    state = loaded;
    ready = true;
  }

  async function searchCourses() {
    const sequence = ++searchSequence;
    const requested = courseSearch.takePending();
    const results = await searchApi.findCourses(requested);
    if (sequence !== searchSequence) return;

    courses = results;
    titles = { ...titles, ...Object.fromEntries(results.map((course) => [course.id, course.title])) };
  }

  function addSource() {
    if (!draft || !selected || !excerpt.trim() || draft.sources.length >= 20) return;

    draft.sources = [...draft.sources, { courseId: selected, excerpt: excerpt.trim() }];
    selected = '';
    excerpt = '';
  }

  async function save(publish: boolean) {
    if (!draft || !state || !draft.name.trim() || api.isLoading) return;

    status = null;
    const saved = await api.saveStudio({ ...draft, revision: state.revision, publish });
    if (saved) {
      state = saved;
      draft = structuredClone(saved.draft);
    }
    status = saved ? (publish ? 'published' : 'saved') : 'failed';
  }
</script>

{#if !ready}
  <Skeleton class="h-72 w-full rounded-2xl" />
{:else if !draft || !state}
  <div class="ui:bg-card rounded-2xl border p-5">
    <p class="text-sm">{$t('learning_coach.studio_failed')}</p>
    <Button class="mt-3" size="sm" variant="outline" onclick={load}>{$t('learning_coach.studio_reload')}</Button>
  </div>
{:else}
  <div class="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_18rem]">
    <section class="ui:bg-card rounded-2xl border p-5">
      <Field.Group>
        <Field.Set>
          <Field.Legend>{$t('learning_coach.studio_title')}</Field.Legend>
          <Field.Group>
            <InputField label={$t('learning_coach.studio_name')} bind:value={draft.name} maxLength={100} />
            <TextareaField
              label={$t('learning_coach.studio_guidance')}
              bind:value={draft.guidance}
              maxlength={2000}
              rows={3}
            />
          </Field.Group>
        </Field.Set>
        <Field.Separator />
        <Field.Set>
          <Field.Legend>{$t('learning_coach.sources')}</Field.Legend>
          <Field.Description>{$t('learning_coach.studio_sources_hint')}</Field.Description>
          <Field.Group>
            {#each draft.sources as source, index (index)}
              <div class="ui:bg-muted/35 rounded-xl border px-3 py-2">
                <div class="flex items-start justify-between gap-2">
                  <p class="text-sm font-medium break-all">{titles[source.courseId] ?? source.courseId}</p>
                  <Button variant="ghost" size="sm" onclick={() => draft?.sources.splice(index, 1)}
                    >{$t('learning_coach.studio_remove')}</Button
                  >
                </div>
                <p class="ui:text-muted-foreground text-xs whitespace-pre-wrap">{source.excerpt}</p>
              </div>
            {/each}
            {#if draft.sources.length < 20}
              <InputField
                label={$t('learning_coach.studio_find_course')}
                value={courseSearch.draft}
                onInput={(event) => courseSearch.input(event.currentTarget.value)}
              />
              <Field.Field>
                <Field.Label>{$t('learning_coach.studio_course')}</Field.Label>
                <Select.Root type="single" bind:value={selected}>
                  <Select.Trigger class="w-full"
                    >{titles[selected] ?? $t('learning_coach.studio_choose')}</Select.Trigger
                  >
                  <Select.Content>
                    {#each courses as course (course.id)}
                      <Select.Item value={course.id}>{course.title}</Select.Item>
                    {/each}
                  </Select.Content>
                </Select.Root>
              </Field.Field>
              <TextareaField label={$t('learning_coach.studio_excerpt')} bind:value={excerpt} rows={3} />
              <Button
                class="self-start"
                variant="outline"
                size="sm"
                disabled={!selected || !excerpt.trim() || excerpt.length > 3000}
                onclick={addSource}
              >
                <BookOpenIcon />{$t('learning_coach.studio_add')}
              </Button>
            {/if}
          </Field.Group>
        </Field.Set>
      </Field.Group>
      <div class="mt-5 flex flex-wrap items-center justify-end gap-2 border-t pt-4">
        {#if status}
          <p class="ui:text-muted-foreground me-auto text-sm" role="status">{$t(`learning_coach.studio_${status}`)}</p>
        {/if}
        <Button variant="secondary" size="sm" disabled={!draft.name.trim() || api.isLoading} onclick={() => save(false)}
          >{$t('learning_coach.save_draft')}</Button
        >
        <Button size="sm" disabled={!draft.name.trim() || api.isLoading} onclick={() => save(true)}
          >{$t('learning_coach.studio_publish')}</Button
        >
      </div>
    </section>
    <aside class="ui:bg-muted/35 rounded-2xl border p-5">
      <SparklesIcon class="ui:text-primary mb-3 size-5" />
      <h2 class="font-semibold">{draft.name || $t('learning_coach.title')}</h2>
      <p class="ui:text-muted-foreground mt-1 text-sm">{$t('learning_coach.studio_preview')}</p>
      {#if draft.guidance}<p class="mt-3 text-sm whitespace-pre-wrap">{draft.guidance}</p>{/if}
      <p class="ui:text-muted-foreground mt-4 text-xs">
        {$t('learning_coach.studio_source_count', { count: draft.sources.length })}
      </p>
      {#if state.published}
        <p class="ui:text-muted-foreground mt-1 text-xs">
          {$t('learning_coach.studio_live', { name: state.published.name })}
        </p>
      {/if}
    </aside>
  </div>
{/if}
