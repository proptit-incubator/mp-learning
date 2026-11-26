<script lang="ts">
  import { getStudentCourseContinuePath } from '$features/course/utils/student-course-navigation';
  import { Button } from '@cio/ui/base/button';
  import { Badge } from '@cio/ui/base/badge';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import CalendarDays from '@lucide/svelte/icons/calendar-days';
  import Lock from '@lucide/svelte/icons/lock';
  import LearningPathEvaluationCard from './learning-path-evaluation-card.svelte';
  import LearningPathStatus from './learning-path-status.svelte';
  import LearningPathCourseProgress from './learning-path-course-progress.svelte';
  import SectionCard from '$features/ui/section-card.svelte';
  import { getIntlLocale } from '$lib/utils/functions/intl-locale';
  import { t } from '$lib/utils/functions/translations';
  import { rankLearnerPaths } from '../utils/path-deadlines';
  import { classroomio, type InferResponseType } from '$lib/utils/services/api';
  import { currentOrg } from '$lib/utils/store/org';
  import { profile } from '$lib/utils/store/user';

  type Response = InferResponseType<(typeof classroomio)['learning-paths']['mine']['$get']>;
  type Paths = Extract<Response, { success: true }>['data'];
  const evaluationsEndpoint = classroomio['learning-paths']['evaluations-mine'];
  type Evaluations = Extract<InferResponseType<typeof evaluationsEndpoint.$get>, { success: true }>['data'];
  let evaluationData = $state<{ scope: string; rows: Evaluations } | null>(null);
  type LoadState = { scope: string; paths: Paths; failed: boolean };

  let loaded = $state<LoadState | null>(null);
  let attempt = $state(0);
  const filters = ['all', 'renewing', 'overdue', 'dueSoon'] as const;
  type Filter = (typeof filters)[number];
  let selected = $state<Filter>('all');
  let now = $state(Date.now());
  const scope = $derived($currentOrg.id && $profile.id ? `${$currentOrg.id}:${$profile.id}` : '');
  const visible = $derived(loaded && loaded.scope === scope ? loaded : null);
  const ranked = $derived(rankLearnerPaths(visible?.paths ?? [], now));
  const filtered = $derived(selected === 'all' ? ranked : ranked.filter((item) => item.state === selected));
  const totals = $derived(
    ranked.reduce(
      (counts, { state }) => {
        if (state === 'renewing' || state === 'overdue' || state === 'dueSoon') counts[state]++;
        return counts;
      },
      { all: ranked.length, renewing: 0, overdue: 0, dueSoon: 0 }
    )
  );

  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), 60_000);
    return () => clearInterval(timer);
  });

  $effect(() => {
    if (scope) selected = 'all';
  });

  $effect(() => {
    const requestScope = scope;
    const requestAttempt = attempt;
    if (!requestScope) return;

    const controller = new AbortController();
    void loadPaths(requestScope, requestAttempt, controller.signal);
    void loadEvaluations(requestScope, controller.signal);
    return () => controller.abort();
  });

  async function loadPaths(requestScope: string, requestAttempt: number, signal: AbortSignal) {
    try {
      const response = await classroomio['learning-paths'].mine.$get({}, { init: { signal } });
      const result = await response.json();
      if (signal.aborted || requestAttempt !== attempt) return;

      loaded = result.success
        ? { scope: requestScope, paths: result.data, failed: false }
        : { scope: requestScope, paths: [], failed: true };
    } catch {
      if (!signal.aborted && requestAttempt === attempt) loaded = { scope: requestScope, paths: [], failed: true };
    }
  }

  const evaluationsByPath = $derived(
    new Map((evaluationData?.scope === scope ? (evaluationData?.rows ?? []) : []).map((item) => [item.pathId, item]))
  );
  async function loadEvaluations(requestScope: string, signal: AbortSignal) {
    try {
      const response = await evaluationsEndpoint.$get({}, { init: { signal } });
      const result = await response.json();
      if (!signal.aborted) evaluationData = { scope: requestScope, rows: result.success ? result.data : [] };
    } catch {
      if (!signal.aborted) evaluationData = { scope: requestScope, rows: [] };
    }
  }
  function dateLabel(value: string) {
    return new Intl.DateTimeFormat(getIntlLocale(), {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Ho_Chi_Minh'
    }).format(new Date(value));
  }
</script>

{#if visible?.failed}
  <div class="ui:bg-card mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4" role="status">
    <p class="text-sm">{$t('learning_paths.load_error')}</p>
    <Button type="button" variant="outline" size="sm" onclick={() => attempt++}>{$t('mp_workspace.retry')}</Button>
  </div>
{:else if visible?.paths.length}
  <SectionCard title={$t('learning_paths.mine_title')} class="mb-6" bodyClass="px-3 sm:px-5">
    {#if selected !== 'all' || totals.renewing + totals.overdue + totals.dueSoon > 0}
      <div class="mb-4 flex flex-wrap gap-2" role="group" aria-label={$t('learning_paths.deadlines.label')}>
        {#each filters as filter (filter)}
          {#if totals[filter] > 0 || selected === filter}
            <Button
              type="button"
              size="sm"
              class="min-h-10"
              variant={selected === filter ? 'default' : 'outline'}
              aria-pressed={selected === filter}
              testId={'learning-path-deadline-' + filter}
              onclick={() => (selected = filter)}
            >
              {$t('learning_paths.deadlines.' + filter)} <span class="tabular-nums">{totals[filter]}</span>
            </Button>
          {/if}
        {/each}
      </div>
    {/if}
    {#if !filtered.length}
      <p class="ui:text-muted-foreground py-4 text-sm" role="status">{$t('learning_paths.deadlines.empty')}</p>
    {/if}
    <div class="grid gap-4">
      {#each filtered as { path, state } (path.id)}
        {@const nextCourse = path.courses.find((item) => item.id === path.nextRequiredItemId && item.courseId)}
        {@const practiceId =
          path.readiness?.scenarioId && ['practice', 'retry'].includes(path.readiness.status)
            ? path.readiness.scenarioId
            : null}
        {@const evaluation = evaluationsByPath.get(path.id)}
        <article
          class="ui:bg-background min-w-0 overflow-hidden rounded-xl border"
          data-testid="assigned-learning-path"
          data-state={state}
        >
          <header class="ui:bg-muted/25 grid gap-4 border-b p-4 sm:p-5">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <h3 class="text-base font-semibold break-words sm:text-lg">{path.title}</h3>
              <LearningPathStatus {state} />
            </div>
            {#if path.description}<p class="ui:text-muted-foreground text-sm break-words">{path.description}</p>{/if}
            <div class="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <LearningPathCourseProgress completed={path.requiredSatisfied} total={path.requiredTotal} />
              {#if path.dueDate}
                <p class="ui:text-muted-foreground inline-flex items-center gap-1.5 text-xs">
                  <CalendarDays class="size-4 shrink-0" aria-hidden="true" />
                  {$t('enrollment.due')}: {dateLabel(path.dueDate)}
                </p>
              {/if}
            </div>
          </header>
          <div class="grid gap-4 p-4 sm:p-5">
            {#if nextCourse?.courseId}
              <div>
                <Button
                  class="min-h-10"
                  href={getStudentCourseContinuePath(nextCourse.courseId)}
                  testId="learning-path-continue"
                >
                  {$t(
                    state === 'renewing' ? 'learning_paths.retake_course' : 'learning_paths.continue_course'
                  )}<ArrowRight aria-hidden="true" />
                </Button>
              </div>
            {/if}
            {#if path.readiness}
              <div
                class="ui:bg-muted/25 min-w-0 space-y-2 rounded-lg border p-3 text-sm"
                data-testid="learning-path-readiness"
                data-readiness={path.readiness.status}
              >
                <p class="ui:text-muted-foreground text-xs font-medium">{$t('learning_paths.qa.title')}</p>
                <p class="font-semibold">{$t('learning_paths.qa.state.' + path.readiness.status)}</p>
                {#if practiceId}
                  {#if path.readiness.scenarioTitle}<p class="ui:text-muted-foreground break-words">
                      {path.readiness.scenarioTitle}
                    </p>{/if}
                  <Button href={'/lms/practice/' + practiceId} class="min-h-10">
                    {$t('learning_paths.qa.practice_now')}<ArrowRight aria-hidden="true" />
                  </Button>
                {/if}
                {#if path.readiness.note && path.readiness.status !== 'coursework'}<p
                    class="ui:text-muted-foreground break-words whitespace-pre-wrap"
                  >
                    {$t('learning_paths.qa.note')}: {path.readiness.note}
                  </p>{/if}
              </div>
            {/if}
            {#if evaluation}
              {#key evaluation.cycle}
                <LearningPathEvaluationCard pathId={path.id} cycle={evaluation.cycle} phases={evaluation.phases} />
              {/key}
            {/if}
            <ol class="divide-y" aria-label={$t('learning_paths.course_list')}>
              {#each path.courses as item (item.id)}
                <li
                  class="grid min-w-0 grid-cols-[2rem_minmax(0,1fr)] items-start gap-2 py-3 last:pb-0 sm:grid-cols-[2rem_minmax(0,1fr)_auto]"
                >
                  <span class="ui:bg-muted flex size-8 items-center justify-center rounded-lg text-xs font-medium"
                    >{item.position}</span
                  >
                  <div class="min-w-0 self-center text-sm break-words">
                    {#if item.courseId && item.state !== 'locked'}
                      <a
                        class="ui:text-primary underline-offset-4 hover:underline focus-visible:underline"
                        href={getStudentCourseContinuePath(item.courseId)}>{item.title}</a
                      >
                    {:else}
                      <span class="ui:text-muted-foreground inline-flex items-center gap-1.5">
                        {#if item.state === 'locked'}<Lock class="size-3.5 shrink-0" aria-hidden="true" />{/if}
                        {item.title ?? $t('learning_paths.state.unavailable')}
                      </span>
                    {/if}
                  </div>
                  <div class="col-start-2 flex flex-wrap items-center gap-1.5 self-center sm:col-start-auto">
                    <Badge
                      variant={item.state === 'completed' || item.state === 'waived'
                        ? 'success'
                        : item.state === 'expired'
                          ? 'warning'
                          : 'secondary'}
                    >
                      {$t('learning_paths.state.' + item.state)}
                    </Badge>
                    <span class="ui:text-muted-foreground text-xs"
                      >{$t(item.required ? 'learning_paths.required' : 'learning_paths.optional')}</span
                    >
                    {#if nextCourse?.id === item.id}<Badge variant="info">{$t('learning_paths.next')}</Badge>{/if}
                  </div>
                </li>
              {/each}
            </ol>
          </div>
        </article>
      {/each}
    </div>
  </SectionCard>
{/if}
