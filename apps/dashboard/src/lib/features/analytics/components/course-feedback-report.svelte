<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '$lib/utils/functions/translations';
  import { getIntlLocale } from '$lib/utils/functions/intl-locale';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import * as Select from '@cio/ui/base/select';
  import { InputField } from '@cio/ui/custom/input-field';
  import { normalizeLearningSearch } from '$features/lms/utils/learning-overview';
  import { CourseFeedbackReportApi } from '../api/course-feedback-report.svelte';
  import type { CourseFeedbackQuarter } from '../utils/types';

  const api = new CourseFeedbackReportApi();
  const quarters: CourseFeedbackQuarter[] = ['0', '1', '2', '3'];
  let search = $state<string | number | null>('');
  const normalizedSearch = $derived(normalizeLearningSearch(String(search ?? '')));
  const matchingCourses = $derived(
    (api.report?.courses ?? []).filter((course) => normalizeLearningSearch(course.title).includes(normalizedSearch))
  );

  onMount(() => {
    void api.load();
    return () => api.cancel();
  });

  function selectQuarter(value: string | undefined) {
    const quarter = quarters.find((option) => option === value);
    if (quarter !== undefined && quarter !== api.quarterOffset) void api.load(quarter);
  }

  function formatNumber(value: number) {
    return new Intl.NumberFormat(getIntlLocale(), { maximumFractionDigits: 1 }).format(value);
  }

  function clearSearch() {
    search = '';
    if (api.report && api.report.courses.length > 1) document.getElementById('course-feedback-search')?.focus();
  }
</script>

<section
  class="ui:bg-card ui:border-border min-w-0 space-y-4 rounded-xl border p-4 sm:p-5"
  aria-labelledby="course-feedback-report-title"
  aria-busy={api.loading}
  data-testid="course-feedback-report"
>
  <div class="flex flex-wrap items-center justify-between gap-3">
    <h2 id="course-feedback-report-title" class="min-w-0 text-base font-semibold">{$t('course_feedback_report.title')}</h2>
    <div class="flex flex-wrap items-center gap-2">
      <Select.Root type="single" value={api.quarterOffset} onValueChange={selectQuarter}>
        <Select.Trigger aria-label={$t('course_feedback_report.quarter_label')} data-testid="course-feedback-quarter">
          {$t(`course_feedback_report.quarters.${api.quarterOffset}`)}
        </Select.Trigger>
        <Select.Content>
          {#each quarters as quarter (quarter)}
            <Select.Item value={quarter} data-testid={`course-feedback-quarter-${quarter}`}>
              {$t(`course_feedback_report.quarters.${quarter}`)}
            </Select.Item>
          {/each}
        </Select.Content>
      </Select.Root>
      <Button variant="outline" size="sm" onclick={() => api.load()} disabled={api.loading}>
        {$t('course_feedback_report.refresh')}
      </Button>
    </div>
  </div>
  {#if api.loading}
    <div class="grid gap-3 sm:grid-cols-2">
      {#each [0, 1] as index (index)}<Skeleton class="h-36 w-full rounded-lg" />{/each}
    </div>
  {:else if api.failed}
    <div role="alert" class="flex flex-wrap items-center justify-between gap-2 text-sm">
      <p>{$t('course_feedback_report.error')}</p>
      <Button variant="outline" size="sm" onclick={() => api.load()}>{$t('mp_workspace.retry')}</Button>
    </div>
  {:else if api.report}
    <h3 class="text-sm font-semibold" data-testid="course-feedback-period">
      {$t('course_feedback_report.period', { quarter: api.report.quarter, year: api.report.year })}
    </h3>
    {#if api.report.truncated}
      <p class="ui:text-muted-foreground text-sm">{$t('course_feedback_report.truncated')}</p>
    {/if}
    {#if api.report.courses.length > 1 || (api.report.courses.length > 0 && search)}
      <div class="space-y-2">
        <div class="flex flex-wrap items-end gap-2">
          <InputField
            name="course-feedback-search"
            label={$t('course_feedback_report.search')}
            className="min-w-0 flex-1 sm:max-w-sm"
            bind:value={search}
            autoComplete={false}
            testId="course-feedback-search"
          />
          <Button
            variant="outline"
            size="sm"
            class="h-9"
            disabled={!search}
            onclick={clearSearch}
            testId="course-feedback-search-clear"
          >
            {$t('course_feedback_report.clear_search')}
          </Button>
        </div>
        <p
          role="status"
          class={normalizedSearch ? 'ui:text-muted-foreground text-sm' : 'sr-only'}
          data-testid="course-feedback-search-count"
        >
          {#if normalizedSearch}
            {$t('course_feedback_report.search_count', { count: matchingCourses.length, total: api.report.courses.length })}
          {/if}
        </p>
      </div>
    {/if}
    {#if !api.report.courses.length}
      <p class="ui:text-muted-foreground rounded-lg border p-4 text-sm" data-testid="course-feedback-empty">
        {$t('course_feedback_report.empty')}
      </p>
    {:else if !matchingCourses.length}
      <p class="ui:text-muted-foreground rounded-lg border p-4 text-sm" data-testid="course-feedback-no-matches">
        {$t('course_feedback_report.no_matches')}
      </p>
    {:else}
      <div class="grid gap-3 sm:grid-cols-2">
        {#each matchingCourses as course (course.courseId)}
          <article
            class="ui:border-border min-w-0 space-y-3 rounded-lg border p-3 sm:p-4"
            data-testid="course-feedback-row"
            data-course-id={course.courseId}
          >
            <h4 class="text-sm font-semibold break-words">{course.title}</h4>
            {#if course.metrics}
              <dl class="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt class="ui:text-muted-foreground text-xs">{$t('course_feedback_report.eligible')}</dt>
                  <dd class="font-semibold tabular-nums" data-testid="course-feedback-eligible">
                    {formatNumber(course.metrics.eligible)}
                  </dd>
                </div>
                <div>
                  <dt class="ui:text-muted-foreground text-xs">{$t('course_feedback_report.participation')}</dt>
                  <dd class="font-semibold tabular-nums" data-testid="course-feedback-participation">
                    {formatNumber(course.metrics.participation)}%
                    <span class="ui:text-muted-foreground text-xs font-normal" data-testid="course-feedback-answered">
                      ({formatNumber(course.metrics.answered)}/{formatNumber(course.metrics.eligible)})
                    </span>
                  </dd>
                </div>
                <div>
                  <dt class="ui:text-muted-foreground text-xs">{$t('course_feedback_report.usefulness')}</dt>
                  <dd class="font-semibold tabular-nums" data-testid="course-feedback-usefulness">
                    {formatNumber(course.metrics.meanUsefulness)}/5
                  </dd>
                </div>
                <div>
                  <dt class="ui:text-muted-foreground text-xs">{$t('course_feedback_report.confidence')}</dt>
                  <dd class="font-semibold tabular-nums" data-testid="course-feedback-confidence">
                    {formatNumber(course.metrics.meanConfidence)}/5
                  </dd>
                </div>
              </dl>
            {:else}
              <p class="ui:text-muted-foreground text-sm" data-testid="course-feedback-suppressed">
                {$t('course_feedback_report.small_cohort')}
              </p>
            {/if}
            <div class="ui:border-border space-y-2 border-t pt-3" data-testid="course-application-report">
              <h5 class="text-sm font-semibold">{$t('application_feedback.title')}</h5>
              {#if course.application}
                <dl class="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt class="ui:text-muted-foreground text-xs">{$t('course_feedback_report.participation')}</dt>
                    <dd class="font-semibold tabular-nums" data-testid="course-application-participation">
                      {formatNumber(course.application.participation)}%
                      <span class="ui:text-muted-foreground text-xs font-normal">
                        ({formatNumber(course.application.answered)}/{formatNumber(course.application.eligible)})
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt class="ui:text-muted-foreground text-xs">{$t('application_feedback.applied_rate')}</dt>
                    <dd class="font-semibold tabular-nums" data-testid="course-application-rate">
                      {#if course.application.appliedRate !== null}
                        {formatNumber(course.application.appliedRate)}%
                      {:else}
                        <span class="ui:text-muted-foreground text-xs font-normal">{$t('application_feedback.rate_hidden')}</span>
                      {/if}
                    </dd>
                  </div>
                </dl>
              {:else}
                <p class="ui:text-muted-foreground text-sm" data-testid="course-application-suppressed">
                  {$t('application_feedback.report_hidden')}
                </p>
              {/if}
            </div>
          </article>
        {/each}
      </div>
    {/if}
  {/if}
</section>
