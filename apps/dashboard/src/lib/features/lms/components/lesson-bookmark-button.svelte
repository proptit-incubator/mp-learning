<script lang="ts">
  import { onMount } from 'svelte';
  import Bookmark from '@lucide/svelte/icons/bookmark';
  import { Button } from '@cio/ui/base/button';
  import { t } from '$lib/utils/functions/translations';
  import { LessonBookmarksApi } from '../api/lesson-bookmarks.svelte';

  let { lessonId }: { lessonId: string } = $props();
  const api = new LessonBookmarksApi();

  onMount(() => {
    void api.loadLesson(lessonId);
    return () => api.cancel();
  });
</script>

{#if !api.unavailable}
  {#if api.saved !== null}
    <div class="mb-4 flex flex-col items-start gap-2 sm:items-end">
      <Button
        type="button"
        size="sm"
        variant={api.saved ? 'light-default' : 'outline'}
        class="min-h-11"
        disabled={api.isLoading || api.pendingLessonId !== null}
        loading={api.pendingLessonId !== null}
        aria-pressed={api.saved}
        testId="lesson-bookmark-toggle"
        onclick={() => api.toggleLesson(lessonId)}
      >
        <Bookmark class={api.saved ? 'fill-current' : ''} aria-hidden="true" />
        {$t(api.saved ? 'lesson_bookmarks.saved' : 'lesson_bookmarks.save')}
      </Button>
      {#if api.mutationError}
        <p class="ui:text-danger-foreground text-sm" role="alert">{$t(api.mutationError)}</p>
      {/if}
    </div>
  {:else if api.loadFailed}
    <div class="mb-4 flex flex-wrap items-center gap-2 sm:justify-end">
      <p class="ui:text-muted-foreground text-sm" role="alert">{$t('lesson_bookmarks.check_error')}</p>
      <Button variant="outline" size="sm" class="min-h-11" onclick={() => api.loadLesson(lessonId)}>
        {$t('mp_workspace.retry')}
      </Button>
    </div>
  {/if}
{/if}
