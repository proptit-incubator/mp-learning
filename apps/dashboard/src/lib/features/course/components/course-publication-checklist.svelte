<script lang="ts">
  import { resolve } from '$app/paths';
  import { Badge } from '@cio/ui/base/badge';
  import { t } from '$lib/utils/functions/translations';
  import { getCoursePublicationChecklist } from '../utils/course-publication-checklist';
  import { liveSessionClock } from '../utils/live-session-phase';
  import type { Course } from '../utils/types';

  interface Props {
    course: Course;
    title: string;
    summary: string;
    publishOnSave: boolean;
  }

  let { course, title, summary, publishOnSave }: Props = $props();

  const prefix = 'course.navItem.settings.publication_checklist';
  const readiness = $derived(getCoursePublicationChecklist(title, summary, course.content, $liveSessionClock));
  const checks = $derived([
    { key: 'course_title', href: '#course-title', passed: readiness.titlePresent },
    { key: 'course_summary', href: '#course-description', passed: readiness.summaryPresent },
    {
      key: 'course_content',
      href: resolve(`/courses/${course.id}/lessons`, {}),
      passed: (readiness.shownContentCount ?? 0) > 0
    }
  ]);
  const passedCount = $derived(checks.filter((check) => check.passed).length);
</script>

<section class="ui:border-border rounded-lg border p-3" aria-labelledby="publication-checklist-heading">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <h3 id="publication-checklist-heading" class="text-sm font-semibold">{$t(`${prefix}.title`)}</h3>
    <span aria-live="polite">
      <Badge variant={passedCount === checks.length ? 'success' : 'warning'}>
        {$t(`${prefix}.count`, { passed: passedCount, total: checks.length })}
      </Badge>
    </span>
  </div>
  <p class="ui:text-muted-foreground mt-1 text-xs">{$t(`${prefix}.description`)}</p>

  <ul class="mt-2 space-y-2">
    {#each checks as check (check.key)}
      <li class="ui:border-border flex flex-wrap items-start justify-between gap-x-3 gap-y-1 border-t pt-2">
        <div class="min-w-0 flex-1 text-sm">
          <a href={check.href} class="ui:text-primary underline underline-offset-2">{$t(`${prefix}.${check.key}`)}</a>
          {#if check.key === 'course_content'}
            <p class="ui:text-muted-foreground mt-1 text-xs">
              {readiness.shownContentCount === null
                ? $t(`${prefix}.content_unknown`)
                : $t(`${prefix}.content_count`, { count: readiness.shownContentCount })}
              {#if readiness.shownContentCount === 0}
                {$t(`${prefix}.content_review`)}
              {/if}
            </p>
          {/if}
        </div>
        <Badge variant={check.passed ? 'success' : 'warning'}>
          {$t(`${prefix}.${check.passed ? 'passed' : 'review'}`)}
        </Badge>
      </li>
    {/each}
  </ul>

  <p class="ui:text-muted-foreground mt-3 text-xs" aria-live="polite">
    {$t(`${prefix}.saved_status`, {
      status: $t(`course.navItem.settings.${course.isPublished ? 'published' : 'unpublished'}`)
    })}
    {#if Boolean(course.isPublished) !== publishOnSave}
      {$t(`${prefix}.${publishOnSave ? 'pending_publish' : 'pending_unpublish'}`)}
    {/if}
  </p>
</section>
