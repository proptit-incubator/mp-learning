<script lang="ts">
  import { onDestroy } from 'svelte';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import { t } from '$lib/utils/functions/translations';
  import { LearningPathCourseDetailsApi } from '../api/learning-path-course-details.svelte';

  let { pathId, employeeId, name, team }: { pathId: string; employeeId: string; name: string; team: boolean } = $props();
  const api = new LearningPathCourseDetailsApi();
  let open = $state(false);
  const regionId = $derived('learning-path-course-details-' + pathId + '-' + employeeId);
  const label = $derived($t('learning_paths.course_details.toggle', { name }));

  onDestroy(() => api.cancel());

  function toggle() {
    open = !open;
    if (open) void load();
    else api.cancel();
  }

  function load() {
    return api.load(pathId, employeeId, team);
  }
</script>

<div class="mt-3 min-w-0">
  <Button
    type="button"
    variant="outline"
    size="sm"
    class="h-auto min-h-10 max-w-full justify-start whitespace-normal text-left"
    aria-expanded={open}
    aria-controls={regionId}
    testId="learning-path-course-details-toggle"
    onclick={toggle}
  >
    <ChevronDown class="shrink-0 transition-transform {open ? 'rotate-180' : ''}" aria-hidden="true" />
    <span class="min-w-0 break-words">{label}</span>
  </Button>
  <div
    id={regionId}
    hidden={!open}
    role="region"
    aria-label={label}
    class="ui:bg-muted/25 mt-2 min-w-0 rounded-lg border p-3"
    data-testid="learning-path-course-details"
  >
    {#if open}
      {#if api.loading}
        <p role="status" class="ui:text-muted-foreground text-sm">
          {$t('learning_paths.course_details.loading')}
        </p>
      {:else if api.failed}
        <p role="alert" class="ui:text-danger-foreground text-sm">
          {$t('learning_paths.course_details.error')}
        </p>
        <Button type="button" size="sm" variant="outline" class="mt-2 min-h-10" onclick={load}>
          {$t('mp_workspace.retry')}
        </Button>
      {:else if api.courses?.length}
        <ol class="divide-y" aria-label={$t('learning_paths.home.coursework_progress')}>
          {#each api.courses as course (course.position)}
            <li
              class="grid min-w-0 grid-cols-[2rem_minmax(0,1fr)] items-start gap-2 py-2 first:pt-0 last:pb-0 sm:grid-cols-[2rem_minmax(0,1fr)_auto]"
              data-testid="learning-path-course-detail-item"
              data-state={course.state}
            >
              <span class="ui:bg-muted flex size-8 items-center justify-center rounded-md text-xs font-medium">
                {course.position}
              </span>
              <span class="min-w-0 self-center text-sm break-words">
                {course.title ?? $t('learning_paths.course_details.unavailable_title')}
              </span>
              <div class="col-start-2 min-w-0 self-center sm:col-start-auto">
                <Badge
                  class="max-w-full whitespace-normal text-left"
                  variant={course.state === 'completed' || course.state === 'waived'
                    ? 'success'
                    : course.state === 'expired' || course.state === 'unavailable'
                      ? 'warning'
                      : 'secondary'}
                >
                  {$t('learning_paths.state.' + course.state)}
                </Badge>
              </div>
            </li>
          {/each}
        </ol>
      {:else}
        <p role="status" class="ui:text-muted-foreground text-sm">{$t('learning_paths.course_details.empty')}</p>
      {/if}
    {/if}
  </div>
</div>
