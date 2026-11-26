<script lang="ts">
  import { onMount } from 'svelte';
  import Bookmark from '@lucide/svelte/icons/bookmark';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import { Button } from '@cio/ui/base/button';
  import { Spinner } from '@cio/ui/base/spinner';
  import { t } from '$lib/utils/functions/translations';
  import { LessonBookmarksApi } from '../api/lesson-bookmarks.svelte';

  const api = new LessonBookmarksApi();

  onMount(() => {
    void api.loadPage();
    return () => api.cancel();
  });
</script>

{#if !api.unavailable}
  <section class="min-w-0 space-y-2 border-t pt-3" aria-labelledby="my-learning-saved-lessons-title">
    <h3 id="my-learning-saved-lessons-title" class="text-sm font-medium">{$t('lesson_bookmarks.title')}</h3>
    <div aria-busy={api.isLoading} data-testid="my-learning-saved-lessons">
      {#if api.loadFailed}
        <div class="flex flex-wrap items-center justify-between gap-2" role="alert">
          <p class="text-sm">{$t('lesson_bookmarks.load_error')}</p>
          <Button variant="outline" size="sm" class="min-h-11" onclick={() => api.loadPage(api.page)}>
            {$t('mp_workspace.retry')}
          </Button>
        </div>
      {:else if api.items === null}
        <div class="ui:text-muted-foreground flex items-center gap-2 text-sm" role="status">
          <Spinner />{$t('lesson_bookmarks.loading')}
        </div>
      {:else if !api.items.length}
        <p class="ui:text-muted-foreground text-sm" role="status">{$t('lesson_bookmarks.empty')}</p>
      {:else}
        {#if api.mutationError}
          <p class="ui:text-danger-foreground mb-2 text-sm" role="alert">{$t(api.mutationError)}</p>
        {/if}
        <ul class="divide-y rounded-lg border">
          {#each api.items as item (item.lessonId)}
            {@const title = item.lessonTitle || $t('exercises.lesson')}
            <li
              class="flex min-w-0 flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
              data-testid="saved-lesson-row"
            >
              <div class="flex min-w-0 items-start gap-3">
                <div
                  class="ui:bg-primary/10 ui:text-primary mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg"
                >
                  <Bookmark class="size-4 fill-current" aria-hidden="true" />
                </div>
                <div class="min-w-0">
                  <p class="text-sm font-medium break-words">{title}</p>
                  <p class="ui:text-muted-foreground mt-0.5 text-xs break-words">{item.courseTitle}</p>
                </div>
              </div>
              <div class="flex shrink-0 flex-wrap items-center gap-2">
                <Button
                  href={`/courses/${item.courseId}/lessons/${item.lessonId}`}
                  variant="outline"
                  size="sm"
                  class="min-h-11"
                  aria-label={`${$t('lesson_bookmarks.open')}: ${title}`}
                  testId="saved-lesson-open"
                >
                  {$t('lesson_bookmarks.open')}<ArrowRight aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  class="min-h-11"
                  disabled={api.isLoading || api.pendingLessonId !== null}
                  loading={api.pendingLessonId === item.lessonId}
                  aria-label={`${$t('lesson_bookmarks.remove')}: ${title}`}
                  testId="saved-lesson-remove"
                  onclick={() => api.removeLesson(item.lessonId)}
                >
                  {$t('lesson_bookmarks.remove')}
                </Button>
              </div>
            </li>
          {/each}
        </ul>
        {#if api.page > 1 || api.hasMore}
          <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
            <Button
              variant="outline"
              size="sm"
              class="min-h-11"
              disabled={api.page === 1}
              onclick={() => api.loadPage(api.page - 1)}
            >
              {$t('lesson_bookmarks.previous')}
            </Button>
            <span class="ui:text-muted-foreground text-sm tabular-nums" aria-live="polite">
              {$t('lesson_bookmarks.page', { page: api.page })}
            </span>
            <Button
              variant="outline"
              size="sm"
              class="min-h-11"
              disabled={!api.hasMore}
              onclick={() => api.loadPage(api.page + 1)}
            >
              {$t('lesson_bookmarks.next')}
            </Button>
          </div>
        {/if}
      {/if}
    </div>
  </section>
{/if}
