<script lang="ts">
  import { untrack } from 'svelte';
  import { Button } from '@cio/ui/base/button';
  import { Progress } from '@cio/ui/base/progress';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
  import ArrowUpRightIcon from '@lucide/svelte/icons/arrow-up-right';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import CalendarClockIcon from '@lucide/svelte/icons/calendar-clock';
  import CheckCheckIcon from '@lucide/svelte/icons/check-check';
  import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
  import LibraryBigIcon from '@lucide/svelte/icons/library-big';
  import PlayIcon from '@lucide/svelte/icons/play';
  import ShieldCheckIcon from '@lucide/svelte/icons/shield-check';
  import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
  import { t } from '$lib/utils/functions/translations';
  import { getIntlLocale } from '$lib/utils/functions/intl-locale';
  import { currentOrg } from '$lib/utils/store/org';
  import { profile } from '$lib/utils/store/user';
  import { LearningWorkspaceApi } from '../api/learning-workspace.svelte';
  import { ApplicationFeedbackSuggestionApi } from '../api/application-feedback-suggestion.svelte';
  import type { ApplicationFeedbackSuggestion } from '../utils/types';
  import CourseCover from '$features/course/components/course-cover.svelte';
  import UpcomingSessionsCard from '$features/lms/components/upcoming-sessions-card.svelte';
  import LibraryCourseCard from '../components/library-course-card.svelte';
  import SectionCard from '$features/ui/section-card.svelte';
  import MyPracticeAssignmentsCard from '$features/practice/components/my-practice-assignments-card.svelte';
  import {
    getStudentCourseDueDate,
    getStudentCourseProgressPercent,
    isStudentCourseAssigned
  } from '$features/course/utils/student-course-progress';
  import EnrollmentStateBadge from '$features/enrollment/components/enrollment-state-badge.svelte';
  import {
    APPLICATION_FEEDBACK_HASH,
    getStudentCourseContinuePath
  } from '$features/course/utils/student-course-navigation';
  import { getLearningSummary } from '../utils/learning-overview';
  import { studentCourseClock } from '$features/course/utils/student-course-clock';
  import { getPathFocus } from '../utils/path-focus';
  import { classroomio, type InferResponseType } from '$lib/utils/services/api';

  const learningApi = new LearningWorkspaceApi();
  const applicationFeedbackApi = new ApplicationFeedbackSuggestionApi();
  let loadedOrganization = $state('');
  const pathsEndpoint = classroomio['learning-paths'].mine;
  type AssignedPaths = Extract<InferResponseType<typeof pathsEndpoint.$get>, { success: true }>['data'];
  const pathScope = $derived($profile.id && $currentOrg.id ? $currentOrg.id + ':' + $profile.id : '');
  let applicationFeedbackEntry = $state(0);
  const applicationFeedbackScope = $derived(pathScope ? `${pathScope}:${applicationFeedbackEntry}` : '');
  let applicationFeedbackResponse = $state<{ scope: string; data: ApplicationFeedbackSuggestion } | null>(null);
  const applicationFeedback = $derived(
    applicationFeedbackResponse?.scope === applicationFeedbackScope ? applicationFeedbackResponse.data : null
  );
  let pathResponse = $state<{ scope: string; paths: AssignedPaths } | null>(null);
  const focusLoading = $derived(Boolean(pathScope && pathResponse?.scope !== pathScope));

  $effect(() => {
    const scope = pathScope;
    if (!scope) return;

    const controller = new AbortController();
    void loadFocus(scope, controller.signal);
    return () => controller.abort();
  });

  $effect(() => {
    const scope = applicationFeedbackScope;
    const organizationId = $currentOrg.id;
    applicationFeedbackResponse = null;
    if (!scope) return;

    const controller = new AbortController();
    untrack(() => void loadApplicationFeedback(scope, organizationId, controller.signal));
    return () => controller.abort();
  });

  async function loadApplicationFeedback(scope: string, organizationId: string, signal: AbortSignal) {
    const data = await applicationFeedbackApi.load(organizationId, signal);
    if (!signal.aborted && scope === applicationFeedbackScope) applicationFeedbackResponse = { scope, data };
  }

  function refreshApplicationFeedbackOnRestore(event: PageTransitionEvent) {
    if (event.persisted) applicationFeedbackEntry += 1;
  }

  async function loadFocus(scope: string, signal: AbortSignal) {
    try {
      const response = await pathsEndpoint.$get({}, { init: { signal } });
      const payload = await response.json();
      if (!signal.aborted) pathResponse = { scope, paths: payload.success ? payload.data : [] };
    } catch {
      if (!signal.aborted) pathResponse = { scope, paths: [] };
    }
  }
  const summary = $derived(getLearningSummary(learningApi.enrolledCourses, $studentCourseClock));
  const focus = $derived(
    getPathFocus(
      pathResponse?.scope === pathScope ? (pathResponse?.paths ?? []) : [],
      new Set(summary.pending.map((course) => course.id)),
      $studentCourseClock
    )
  );
  const heroCourse = $derived(
    focus?.kind === 'course'
      ? (summary.pending.find((course) => course.id === focus?.itemId) ?? null)
      : focus
        ? null
        : (summary.pending[0] ?? null)
  );
  const otherCourses = $derived(summary.pending.filter((course) => course.id !== heroCourse?.id).slice(0, 4));
  const heroProgress = $derived(
    focus
      ? Math.round((focus.completed / Math.max(1, focus.total)) * 100)
      : heroCourse
        ? getStudentCourseProgressPercent(heroCourse)
        : 0
  );
  const focusHref = $derived(
    focus?.kind === 'practice'
      ? '/lms/practice/' + focus.itemId
      : heroCourse
        ? getStudentCourseContinuePath(heroCourse.id)
        : null
  );
  const upcomingSessions = $derived(
    learningApi.enrolledCourses
      .filter((course) => course.upcomingSession)
      .map((course) => ({
        lessonId: course.upcomingSession!.lessonId,
        courseTitle: course.title,
        lessonTitle: course.upcomingSession!.lessonTitle,
        callUrl: course.upcomingSession!.callUrl,
        lessonAt: course.upcomingSession!.lessonAt,
        timezone: course.upcomingSession!.sessionTimezone
      }))
      .sort(
        (leftSession, rightSession) =>
          new Date(leftSession.lessonAt).getTime() - new Date(rightSession.lessonAt).getTime()
      )
  );
  const emptyEnrollment = $derived(
    !learningApi.isWorkspaceLoading &&
      !learningApi.loadFailed &&
      !focusLoading &&
      !focus &&
      learningApi.enrolledCourses.length === 0
  );
  const metrics = $derived([
    {
      value: learningApi.enrolledCourses.length,
      label: 'mp_workspace.enrolled',
      href: '/lms/mylearning'
    },
    {
      value: summary.pending.length,
      label: 'my_learning.progress',
      href: '/lms/mylearning'
    },
    {
      value: summary.completed.length,
      label: 'my_learning.complete',
      href: '/lms/mylearning?tab=completed'
    },
    {
      value: summary.mandatory.length,
      label: 'mp_workspace.pending_mandatory',
      href: '/lms/mylearning?tab=todo'
    }
  ]);

  $effect(() => {
    const organizationId = $currentOrg.id;
    const profileId = $profile.id;
    if (!organizationId || !profileId || loadedOrganization === organizationId) return;

    loadedOrganization = organizationId;
    untrack(() => void learningApi.loadWorkspace());
  });

  function formatDate(value: string, timeZone?: string) {
    return new Intl.DateTimeFormat(getIntlLocale(), { day: '2-digit', month: 'short', timeZone }).format(
      new Date(value)
    );
  }
</script>

<svelte:window onpageshow={refreshApplicationFeedbackOnRestore} />

<div class="learning-workspace flex flex-col gap-6 pb-10" aria-busy={learningApi.isWorkspaceLoading}>
  {#if learningApi.loadFailed}
    <div
      role="alert"
      class="ui:bg-danger-soft ui:text-danger-foreground flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
    >
      <p class="text-sm">{$t('mp_workspace.load_error')}</p>
      <Button variant="outline" size="sm" onclick={() => learningApi.loadWorkspace()}>{$t('mp_workspace.retry')}</Button
      >
    </div>
  {/if}

  {#if !learningApi.loadFailed}
    {#if learningApi.isWorkspaceLoading || focusLoading}
      <Skeleton class="h-48 w-full rounded-2xl" />
    {:else}
      <section class="ui:bg-card ui:shadow-card min-w-0 rounded-2xl border p-4 sm:p-6" data-testid="learning-home-focus">
        <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
          <div class="min-w-0 flex-1 space-y-3">
            {#if focus || heroCourse}
              <p class="ui:text-primary text-sm font-medium">{$t('mp_workspace.next_up')}</p>
            {/if}
            <h2 class="text-xl leading-snug font-semibold tracking-tight break-words sm:text-2xl">
              {focus
                ? focus.title
                : heroCourse
                  ? heroCourse.title
                  : $t(
                      learningApi.enrolledCourses.length
                        ? 'lms_home.hero_all_done_title'
                        : 'lms_home.hero_empty_title'
                    )}
            </h2>
            {#if focus}
              <p class="ui:text-muted-foreground text-sm break-words">
                {$t('learning_paths.home.from_path')}: {focus.pathTitle}
              </p>
              <div class="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
                <span class="ui:bg-muted ui:text-foreground rounded-md px-2 py-1 font-medium">
                  {$t(focus.kind === 'practice' ? 'learning_paths.home.practice_required' : 'lms_home.mandatory')}
                </span>
                {#if focus.state === 'expired'}
                  <span class="ui:bg-warning-soft ui:text-warning-foreground rounded-md px-2 py-1">
                    {$t('learning_paths.renewal_required')}
                  </span>
                {/if}
                {#if focus.dueDate}
                  <span class="ui:text-muted-foreground inline-flex items-center gap-1.5">
                    <CalendarClockIcon class="custom size-3.5 shrink-0" />{$t('enrollment.due')}: {formatDate(
                      focus.dueDate,
                      'Asia/Ho_Chi_Minh'
                    )}
                  </span>
                {/if}
              </div>
            {:else if heroCourse}
              {@const deadline = getStudentCourseDueDate(heroCourse)}
              <div class="ui:text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
                <span class="inline-flex items-center gap-1.5">
                  <BookOpenIcon class="custom size-3.5 shrink-0" />{$t('lms_home.lesson_count', {
                    count: heroCourse.lessonCount ?? 0
                  })}
                </span>
                {#if isStudentCourseAssigned(heroCourse)}
                  <span class="ui:bg-muted ui:text-foreground inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium">
                    <ShieldCheckIcon class="custom size-3.5 shrink-0" />{$t('lms_home.mandatory')}
                  </span>
                {/if}
                {#if deadline}
                  <span class="inline-flex items-center gap-1.5">
                    <CalendarClockIcon class="custom size-3.5 shrink-0" />{$t('enrollment.due')}: {formatDate(deadline)}
                  </span>
                {/if}
              </div>
            {:else}
              <p class="ui:text-muted-foreground max-w-md text-sm leading-relaxed">
                {$t(
                  learningApi.enrolledCourses.length
                    ? 'lms_home.hero_all_done_description'
                    : 'lms_home.hero_empty_description'
                )}
              </p>
            {/if}
            {#if focusHref}
              <div class="max-w-md space-y-1.5">
                <div class="ui:text-muted-foreground flex items-center justify-between gap-2 text-xs">
                  <span>{$t(focus ? 'learning_paths.home.coursework_progress' : 'dashboard.progress')}</span>
                  <span class="ui:text-foreground font-medium tabular-nums">{heroProgress}%</span>
                </div>
                <Progress
                  value={heroProgress}
                  class="h-1.5"
                  aria-label={$t(focus ? 'learning_paths.home.coursework_progress' : 'dashboard.progress')}
                />
              </div>
            {/if}
          </div>
          {#if focusHref}
            <Button href={focusHref} size="lg" class="min-h-11 w-full gap-2 sm:w-auto" testId="learning-continue">
              <PlayIcon class="size-4" />{$t(
                focus?.kind === 'practice'
                  ? 'learning_paths.qa.practice_now'
                  : focus?.state === 'expired'
                    ? 'learning_paths.retake_course'
                    : 'dashboard.continue_learning'
              )}<ArrowRightIcon class="size-4" />
            </Button>
          {:else}
            <Button href="/lms/explore" size="lg" class="min-h-11 w-full gap-2 sm:w-auto" testId="learning-browse">
              <LibraryBigIcon class="size-4" />{$t('lms_home.browse_library')}<ArrowRightIcon class="size-4" />
            </Button>
          {/if}
        </div>
        {#if summary.overdue.length > 0}
          <div class="ui:border-border mt-4 border-t pt-3">
            <a
              href="/lms/mylearning?tab=todo&status=overdue"
              data-testid="learning-home-overdue"
              class="ui:text-muted-foreground ui:hover:text-foreground inline-flex min-h-11 items-center gap-2 rounded-md text-xs"
            >
              <span class="ui:bg-warning-soft ui:text-warning-foreground grid size-6 shrink-0 place-items-center rounded-md">
                <TriangleAlertIcon class="custom size-3.5" />
              </span>
              <span>{$t('mp_workspace.overdue_notice', { count: summary.overdue.length })}</span>
              <ChevronRightIcon class="size-3.5 shrink-0" />
            </a>
          </div>
        {/if}
      </section>
    {/if}

    {#if emptyEnrollment}
      <a
        href="/lms/mylearning"
        data-testid="learning-home-assignment-hint"
        class="ui:text-muted-foreground ui:hover:text-foreground flex min-h-10 items-center gap-2 rounded-md text-sm"
      >
        <span class="ui:bg-muted grid size-8 shrink-0 place-items-center rounded-lg">
          <BookOpenIcon class="size-4" aria-hidden="true" />
        </span>
        <span class="min-w-0 flex-1">{$t('lms_home.assignments_hint')}</span>
        <ChevronRightIcon class="size-4 shrink-0" aria-hidden="true" />
      </a>
    {:else}
      <section class="ui:bg-card rounded-xl border p-4" aria-label={$t('mp_workspace.learning_snapshot')}>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-semibold">{$t('mp_workspace.learning_snapshot')}</h2>
          {#if !learningApi.isWorkspaceLoading && focusHref}
            <a href="/lms/explore" class="ui:text-primary rounded-sm text-xs font-medium hover:underline">
              {$t('page_titles.explore')}
            </a>
          {/if}
        </div>
        <div class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {#each metrics as metric (metric.label)}
            <a href={metric.href} class="ui:bg-muted/50 ui:hover:bg-muted min-w-0 rounded-lg px-3 py-2 transition-colors">
              {#if learningApi.isWorkspaceLoading}
                <Skeleton class="mb-1 h-6 w-8" />
              {:else}
                <span class="block text-xl leading-tight font-semibold tabular-nums">{metric.value}</span>
              {/if}
              <span class="ui:text-muted-foreground block text-xs leading-relaxed">{$t(metric.label)}</span>
            </a>
          {/each}
        </div>
        {#if !learningApi.isWorkspaceLoading}
          <div class="ui:border-border mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t pt-3">
            {#if summary.totalItems > 0}
              <div class="min-w-0 space-y-0.5">
                <p class="text-xs font-medium">{$t('mp_workspace.your_journey')}</p>
                <p class="ui:text-muted-foreground text-xs">
                  {$t('dashboard.items_done', { completed: summary.completedItems, total: summary.totalItems })}
                  {#if learningApi.enrolledCourses.length > 1 || !focusHref || focus}
                    · {summary.progress}% {$t('dashboard.completion')}
                  {/if}
                </p>
              </div>
            {/if}
            <a
              href="/lms/certificates"
              class="ui:text-primary inline-flex min-h-8 items-center gap-1.5 rounded-md text-xs font-medium hover:underline"
            >
              {$t('page_titles.certificates')}<ArrowUpRightIcon class="size-3.5" />
            </a>
          </div>
        {/if}
      </section>
    {/if}

    <MyPracticeAssignmentsCard />

    {#if upcomingSessions.length}<UpcomingSessionsCard sessions={upcomingSessions} />{/if}

    {#if !emptyEnrollment}
      <div class="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <SectionCard title={$t('dashboard.currently_learning')} bodyClass="px-2! pb-2!">
          {#snippet action()}<Button variant="ghost" size="sm" class="ui:text-primary" href="/lms/mylearning"
              >{$t('dashboard.view_more')}<ArrowRightIcon class="size-3.5" /></Button
            >{/snippet}
          {#if learningApi.isWorkspaceLoading}
            <div class="space-y-3 p-3">
              {#each [0, 1, 2] as index (index)}<Skeleton class="h-20 w-full rounded-lg" />{/each}
            </div>
          {:else if otherCourses.length}
            <ul class="ui:divide-border divide-y">
              {#each otherCourses as course (course.id)}
                {@const progress = getStudentCourseProgressPercent(course)}
                <li>
                  <a
                    href={getStudentCourseContinuePath(course.id)}
                    class="group ui:hover:bg-muted/60 flex items-center gap-4 rounded-lg p-3 transition-colors"
                  >
                    <CourseCover
                      title={course.title}
                      src={course.bannerImage}
                      class="aspect-[4/3] w-20 shrink-0 rounded-lg"
                      initialsClass="text-sm bottom-2 left-2"
                    />
                    <div class="min-w-0 flex-1 space-y-2">
                      <p class="line-clamp-2 text-sm font-medium">{course.title}</p>
                      <div class="flex items-center gap-3">
                        <Progress value={progress} class="h-1.5 flex-1" /><span
                          class="ui:text-muted-foreground text-xs tabular-nums">{progress}%</span
                        >
                      </div>
                    </div>
                    <ChevronRightIcon class="ui:text-muted-foreground size-4 shrink-0" />
                  </a>
                </li>
              {/each}
            </ul>
          {:else}
            <Empty
              class="py-5! md:p-6!"
              title={$t(heroCourse ? 'lms_home.no_other_courses' : 'dashboard.no_courses')}
              description={$t('lms_home.recommended_description')}
              icon={BookOpenIcon}
              ><Button variant="link" size="sm" href="/lms/explore">{$t('lms_home.open_library')}</Button></Empty
            >
          {/if}
        </SectionCard>
        <SectionCard title={$t('lms_home.mandatory_title')} description={$t('lms_home.mandatory_description')}>
          {#if learningApi.isWorkspaceLoading}
            <div class="space-y-3">
              {#each [0, 1, 2] as index (index)}<Skeleton class="h-14 w-full rounded-lg" />{/each}
            </div>
          {:else if summary.mandatory.length}
            <ul class="space-y-3">
              {#each summary.mandatory.slice(0, 4) as course (course.id)}
                {@const deadline = getStudentCourseDueDate(course)}
                <li>
                  <a
                    href={getStudentCourseContinuePath(course.id)}
                    class="ui:hover:bg-muted/60 flex items-start gap-3 rounded-lg py-2 transition-colors"
                  >
                    <span
                      class="ui:bg-warning-soft ui:text-warning-foreground mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg"
                      ><ShieldCheckIcon class="custom size-4" /></span
                    >
                    <span class="min-w-0 flex-1 space-y-1.5"
                      ><span class="line-clamp-2 block text-[13px] leading-relaxed font-medium">{course.title}</span
                      >{#if deadline}<span class="ui:text-muted-foreground block text-xs"
                          >{$t('enrollment.due')}: {formatDate(deadline)}</span
                        >{/if}<EnrollmentStateBadge state={course.enrollment?.state} /></span
                    >
                  </a>
                </li>
              {/each}
            </ul>
            <Button variant="outline" size="sm" class="mt-4 w-full" href="/lms/mylearning?tab=todo"
              >{$t('mp_workspace.view_mandatory')}<ArrowRightIcon class="size-3.5" /></Button
            >
          {:else}
            <div
              class="ui:bg-success-soft ui:text-success-foreground flex items-start gap-3 rounded-lg p-4 text-sm leading-relaxed"
            >
              <CheckCheckIcon class="custom mt-0.5 size-5 shrink-0" />
              <p>{$t('lms_home.mandatory_empty')}</p>
            </div>
          {/if}
        </SectionCard>
      </div>
    {/if}

    {#if learningApi.isWorkspaceLoading || learningApi.recommendedCourses.length}
      <section class="space-y-4">
        <div class="flex items-center justify-between gap-3">
          <div class="space-y-1">
            <p class="ui:text-primary text-[10px] font-semibold tracking-[.12em] uppercase">
              {$t('mp_workspace.keep_growing')}
            </p>
            <h2 class="text-base font-semibold">{$t('dashboard.explore_more_courses')}</h2>
          </div>
          {#if !emptyEnrollment}
            <Button variant="ghost" size="sm" class="ui:text-primary shrink-0" href="/lms/explore"
              >{$t('dashboard.view_more')}<ArrowRightIcon class="size-3.5" /></Button
            >
          {/if}
        </div>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {#if learningApi.isWorkspaceLoading}
            {#each [0, 1, 2] as index (index)}<Skeleton class="h-56 w-full rounded-xl" />{/each}
          {:else}
            {#each learningApi.recommendedCourses as course (course.id)}
              <LibraryCourseCard {course} />
            {/each}
          {/if}
        </div>
      </section>
    {/if}

    {#if !learningApi.isWorkspaceLoading && !focusLoading && applicationFeedback}
      <a
        href={`/courses/${applicationFeedback.courseId}/lessons${APPLICATION_FEEDBACK_HASH}`}
        data-testid="learning-home-application-feedback"
        class="ui:bg-card ui:hover:bg-muted/60 flex min-h-11 min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border p-4 transition-colors"
      >
        <div class="min-w-0 flex-1 space-y-1">
          <p class="ui:text-muted-foreground text-xs">{$t('application_feedback.home_title')}</p>
          <p class="text-sm font-medium break-words">{applicationFeedback.title}</p>
        </div>
        <span class="ui:text-muted-foreground inline-flex items-center gap-1 text-sm">
          {$t('application_feedback.home_action')}<ChevronRightIcon class="size-4 shrink-0" aria-hidden="true" />
        </span>
      </a>
    {/if}
  {/if}
</div>

<style>
  .learning-workspace :global(:is(a, button):focus-visible) {
    outline: 2px solid var(--ring);
    outline-offset: 4px;
  }
</style>
