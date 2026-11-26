<script lang="ts">
  import { Badge } from '@cio/ui/base/badge';
  import { t } from '$lib/utils/functions/translations';
  import { isRolloutBlocked } from '../utils/learning-path-rollout';
  import type { LearningPath } from '../utils/types';

  let {
    path,
    checking = false,
    serverBlocked = false
  }: { path: LearningPath; checking?: boolean; serverBlocked?: boolean } = $props();

  const requiredCount = $derived(path.courses.filter(({ required }) => required).length);
  const missingCount = $derived(path.courses.filter(({ courseId, title }) => !courseId || title === null).length);
  const blocked = $derived(isRolloutBlocked(path) || serverBlocked);
  const state = $derived(checking ? 'checking' : blocked ? 'blocked' : 'available');
</script>

<div
  class="ui:bg-muted/25 grid min-w-0 gap-3 rounded-lg border p-3 text-sm"
  role="group"
  aria-label={$t('learning_paths.rollout.title')}
  data-testid="learning-path-rollout-preview"
>
  <div class="flex min-w-0 flex-wrap items-center justify-between gap-2">
    <p class="font-medium">{$t('learning_paths.rollout.title')}</p>
    <span class="min-w-0" role="status" data-testid="learning-path-rollout-status" data-state={state}>
      <Badge class="max-w-full whitespace-normal text-left" variant={checking ? 'secondary' : blocked ? 'destructive' : 'success'}>
        {$t(`learning_paths.rollout.${state}`)}
      </Badge>
    </span>
  </div>
  {#if blocked}
    <p class="ui:text-danger-foreground" role="alert">{$t('learning_paths.rollout.blocker')}</p>
  {/if}
  <div class="flex min-w-0 flex-wrap gap-1.5" data-testid="learning-path-rollout-counts">
    <Badge variant="outline" class="max-w-full whitespace-normal">{$t('learning_paths.rollout.required_count', { count: requiredCount })}</Badge>
    <Badge variant="secondary" class="max-w-full whitespace-normal">
      {$t('learning_paths.rollout.optional_count', { count: path.courses.length - requiredCount })}
    </Badge>
    {#if missingCount}
      <Badge variant="destructive" class="max-w-full whitespace-normal">
        {$t('learning_paths.rollout.missing_count', { count: missingCount })}
      </Badge>
    {/if}
  </div>
  <p class="ui:text-muted-foreground" data-testid="learning-path-rollout-order" data-sequential={path.sequential}>
    {$t(path.sequential ? 'learning_paths.rollout.sequential' : 'learning_paths.rollout.free_order')}
  </p>
  {#if path.courses.length}
    <details open={path.courses.length <= 4} class="min-w-0">
      <summary
        class="ui:focus-visible:ring-ring cursor-pointer rounded font-medium focus-visible:ring-2 focus-visible:outline-none"
        data-testid="learning-path-rollout-courses-toggle"
      >
        {$t('learning_paths.course_list')} ({path.courses.length})
      </summary>
      <ol class="mt-2 grid min-w-0 gap-2" aria-label={$t('learning_paths.course_list')} data-testid="learning-path-rollout-courses">
        {#each path.courses as course, index (course.id)}
          <li
            class="flex min-w-0 items-start gap-2 border-t pt-2"
            data-testid="learning-path-rollout-course"
            data-required={course.required}
            data-available={Boolean(course.courseId && course.title !== null)}
          >
            <span class="ui:text-muted-foreground shrink-0 tabular-nums">{index + 1}.</span>
            <div class="grid min-w-0 gap-1">
              <span class="[overflow-wrap:anywhere]">
                {(course.courseId && course.title) ?? $t('learning_paths.course_details.unavailable_title')}
              </span>
              <span class="ui:text-muted-foreground text-xs">
                {$t(course.required ? 'learning_paths.required' : 'learning_paths.optional')}
              </span>
            </div>
          </li>
        {/each}
      </ol>
    </details>
  {:else}
    <p class="ui:text-danger-foreground">{$t('learning_paths.rollout.no_courses')}</p>
  {/if}
  <div
    class="grid min-w-0 gap-1 border-t pt-3"
    data-testid="learning-path-rollout-qa"
    data-qa={path.practiceScenarioId ? (path.practiceScenarioTitle === null ? 'unavailable' : 'required') : 'none'}
  >
    <p class="font-medium">{$t('learning_paths.qa.title')}</p>
    {#if path.practiceScenarioId}
      <p class="[overflow-wrap:anywhere]">
        {path.practiceScenarioTitle ?? $t('learning_paths.qa.state.unavailable')}
      </p>
      <p class="ui:text-muted-foreground text-xs">{$t('learning_paths.rollout.qa_requirement')}</p>
    {:else}
      <p class="ui:text-muted-foreground">{$t('learning_paths.qa.no_requirement')}</p>
    {/if}
  </div>
</div>
