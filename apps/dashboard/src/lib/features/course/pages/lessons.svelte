<script lang="ts">
  import { courseHasLiveSession } from '$features/course/utils/live-session';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { Empty } from '@cio/ui/custom/empty';
  import { Spinner } from '@cio/ui/base/spinner';
  import { Button } from '@cio/ui/base/button';
  import RotateCcwIcon from '@lucide/svelte/icons/rotate-ccw';
  import { classroomio } from '$lib/utils/services/api';
  import { ApiError } from '$lib/utils/services/api/types';
  import { getIntlLocale } from '$lib/utils/functions/intl-locale';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import TemplateUpdateAlert from '$features/course/components/template-update-alert.svelte';
  import RenewalDiagnosticLearner from '$features/course/components/renewal-diagnostic-learner.svelte';
  import TrainingFeedbackCard from '$features/course/components/training-feedback-card.svelte';
  import QuickReferenceLearner from '$features/course/components/quick-reference-learner.svelte';
  import ContentList from '$features/course/components/lesson/content-list.svelte';
  import ContentSectionList from '$features/course/components/lesson/content-section-list.svelte';
  import LearnerContentSearch from '$features/course/components/lesson/learner-content-search.svelte';
  import PastSessionsSection from '$features/course/components/lesson/past-sessions-section.svelte';
  import CourseContentIcon from '$features/course/components/course-content-icon.svelte';
  import { contentApi, courseApi } from '$features/course/api';
  import { t } from '$lib/utils/functions/translations';
  import { isOrgStudent } from '$lib/utils/store/app';
  import { currentOrg, studentPreviewCourseId } from '$lib/utils/store/org';
  import { profile } from '$lib/utils/store/user';
  import { getPastLiveSessions, liveSessionClock } from '$features/course/utils/live-session-phase';
  import { getCourseContent } from '$features/course/utils/content';
  import { getFirstIncompleteNavigableContent } from '$features/course/utils/content-navigation';
  import { checkRenewalDiagnosticPreview } from '$features/course/utils/renewal-diagnostic-preview';
  import { ContentType } from '@cio/utils/constants/content';
  import { ROLE } from '@cio/utils/constants';
  import { flip } from 'svelte/animate';
  import { tick } from 'svelte';
  import { dndzone, TRIGGERS, type DndEvent, type DndEventInfo } from 'svelte-dnd-action';
  import {
    buildSidebarOutline,
    outlineReorderPayload,
    outlineToCourseContent,
    toOutlineEntry,
    updateSidebarOutlineZone
  } from '$features/course/utils/sidebar-outline';
  import type { ContentDndItem, SidebarOutlineEntry } from '$features/course/utils/types';

  interface Props {
    courseId: string;
    reorder?: boolean;
  }

  let { courseId, reorder = $bindable(false) }: Props = $props();

  const contentData = $derived(getCourseContent(courseApi.course));
  const contentLength = $derived(contentData.grouped ? contentData.sections.length : contentData.items.length);
  const contentItems = $derived(
    contentData.grouped ? contentData.sections.flatMap((section) => section.items) : contentData.items
  );
  const navigableContentItems = $derived(
    contentItems.filter((item) => item.type === ContentType.Lesson || item.type === ContentType.Exercise)
  );
  const hasFinishedCourseContent = $derived(
    navigableContentItems.length > 0 && navigableContentItems.every((item) => item.isComplete)
  );

  const sectionsTotal = $derived(
    contentData.grouped ? contentData.sections.filter((section) => section.id !== 'ungrouped').length : 0
  );
  const isLiveCourse = $derived(courseHasLiveSession(courseApi.course));
  const lessonsTotal = $derived(contentItems.filter((item) => item.type === ContentType.Lesson).length);
  const exercisesTotal = $derived(contentItems.filter((item) => item.type === ContentType.Exercise).length);

  const ROOT_FLIP_MS = 200;
  const OUTLINE_DND_TYPE = 'lessons-page-outline';
  let draggedOutline = $state<SidebarOutlineEntry[] | null>(null);
  let isDraggingSection = $state(false);
  let isSavingOutline = $state(false);
  let finalizeVersion = 0;
  const outline = $derived(draggedOutline ?? buildSidebarOutline(contentData));

  function handleZoneConsider(sectionId: string | null, entries: SidebarOutlineEntry[], info: DndEventInfo) {
    if (info.trigger === TRIGGERS.DRAG_STARTED) {
      isDraggingSection = outline.some((entry) => entry.id === info.id && entry.kind === 'section');
    }
    draggedOutline = updateSidebarOutlineZone(outline, sectionId, entries);
  }

  async function handleZoneFinalize(sectionId: string | null, entries: SidebarOutlineEntry[], info: DndEventInfo) {
    draggedOutline = updateSidebarOutlineZone(outline, sectionId, entries);
    if (info.trigger === TRIGGERS.DROPPED_INTO_ANOTHER) return;

    const version = ++finalizeVersion;
    await tick();
    if (version !== finalizeVersion) return;

    const course = courseApi.course;
    const finalOutline = draggedOutline ?? outline;
    isDraggingSection = false;
    if (!course?.content) {
      draggedOutline = null;
      return;
    }

    const previousContent = course.content;
    const payload = outlineReorderPayload(finalOutline);
    course.content = outlineToCourseContent(finalOutline, true);
    draggedOutline = null;
    isSavingOutline = true;
    const isSaved = await contentApi.reorder(course.id, payload);
    isSavingOutline = false;
    if (isSaved || courseApi.course?.id !== course.id) return;

    courseApi.course.content = previousContent;
  }

  function handleRootConsider(event: CustomEvent<DndEvent<SidebarOutlineEntry | ContentDndItem>>) {
    handleZoneConsider(null, event.detail.items.map(toOutlineEntry), event.detail.info);
  }

  function handleRootFinalize(event: CustomEvent<DndEvent<SidebarOutlineEntry | ContentDndItem>>) {
    void handleZoneFinalize(null, event.detail.items.map(toOutlineEntry), event.detail.info);
  }

  let isFetching: boolean = $state(false);
  let hasHandledNext = $state(false);

  type RenewalStatus = 'not_due' | 'ready_to_start' | 'in_progress';
  type Renewal = { scope: string; status: RenewalStatus | 'failed'; expiredAt: string | null };
  let checkedRenewal = $state<Renewal | null>(null);
  let retryRenewal = $state(0);
  let renewalHeading = $state<HTMLHeadingElement | null>(null);
  let startingScope = $state('');
  let startFailureScope = $state('');

  const isCourseLoadedForThisPage = $derived(courseApi.course?.id === courseId);
  const needsRenewalCheck = $derived(
    isCourseLoadedForThisPage && Boolean(courseApi.course?.recertificationMonths) && $isOrgStudent !== false
  );
  const renewalScope = $derived(needsRenewalCheck && $isOrgStudent && $profile.id ? `${courseId}:${$profile.id}` : '');
  const renewal = $derived(checkedRenewal?.scope === renewalScope ? checkedRenewal : null);
  const canOpenProgress = $derived(
    !needsRenewalCheck || renewal?.status === 'not_due' || renewal?.status === 'in_progress'
  );
  const canSearchContent = $derived(
    isCourseLoadedForThisPage &&
      canOpenProgress &&
      $isOrgStudent === true &&
      $studentPreviewCourseId !== courseId &&
      !reorder &&
      !!$profile.id &&
      !!$currentOrg.id &&
      courseApi.course?.group?.organizationId === $currentOrg.id &&
      courseApi.course?.group?.members.some(
        (member) =>
          member.id === courseApi.group.memberId && member.profileId === $profile.id && member.roleId === ROLE.STUDENT
      ) &&
      navigableContentItems.length > 0
  );
  const canResolveNext = $derived(
    isCourseLoadedForThisPage && navigableContentItems.length > 0 && !hasHandledNext && canOpenProgress
  );
  const isNextRequested = $derived(page.url.searchParams.get('next') === 'true');
  const hasNoNavigableContent = $derived(isCourseLoadedForThisPage && navigableContentItems.length === 0);
  const isResolvingNext = $derived(
    isNextRequested &&
      !hasNoNavigableContent &&
      (renewal === null || (renewal.status !== 'ready_to_start' && renewal.status !== 'failed'))
  );

  $effect(() => {
    const scope = renewalScope;
    const currentCourseId = courseId;
    const attempt = retryRenewal;
    if (!scope) return;
    const controller = new AbortController();
    void loadRenewal(scope, currentCourseId, attempt, controller.signal);
    return () => controller.abort();
  });

  $effect(() => {
    if (isNextRequested && renewal?.status === 'ready_to_start') renewalHeading?.focus({ preventScroll: true });
  });

  async function loadRenewal(scope: string, currentCourseId: string, attempt: number, signal: AbortSignal) {
    const failed: Renewal = { scope, status: 'failed', expiredAt: null };
    try {
      const response = await classroomio.course[':courseId'].recertification.$get(
        { param: { courseId: currentCourseId } },
        { init: { signal } }
      );
      const result = await response.json();
      if (!signal.aborted && scope === renewalScope && attempt === retryRenewal)
        checkedRenewal = result.success ? { scope, ...result.data } : failed;
    } catch (error) {
      if (signal.aborted || scope !== renewalScope || attempt !== retryRenewal) return;
      // Legacy enrollments and non-internal courses can be readable without being eligible for renewal.
      checkedRenewal =
        error instanceof ApiError && error.status === 404 ? { scope, status: 'not_due', expiredAt: null } : failed;
    }
  }

  async function startRenewal() {
    const scope = renewalScope;
    const currentCourseId = courseId;
    const startUrl = page.url.href;
    if (!scope || startingScope === scope || renewal?.status !== 'ready_to_start') return;

    startingScope = scope;
    startFailureScope = '';
    try {
      const response = await classroomio.course[':courseId'].recertification.$post({
        param: { courseId: currentCourseId },
        json: {}
      });
      const result = await response.json();
      if (scope !== renewalScope || page.url.href !== startUrl) return;

      if (!result.success || result.data.status !== 'in_progress') {
        startFailureScope = scope;
        return;
      }
      const hasOptionalCheck = await checkRenewalDiagnosticPreview(async (signal) => {
        const check = await classroomio.course[':courseId'].recertification.diagnostic.$get(
          { param: { courseId: currentCourseId } },
          { init: { signal } }
        );
        const result = await check.json();
        return result.success && result.data.status === 'ready';
      });
      if (scope === renewalScope && page.url.href === startUrl)
        window.location.assign(`/courses/${currentCourseId}/lessons${hasOptionalCheck ? '' : '?next=true'}`);
    } catch {
      if (scope === renewalScope && page.url.href === startUrl) startFailureScope = scope;
    } finally {
      if (startingScope === scope) startingScope = '';
    }
  }

  function renewalDate(value: string) {
    return new Intl.DateTimeFormat(getIntlLocale(), {
      dateStyle: 'long',
      timeZone: 'Asia/Ho_Chi_Minh'
    }).format(new Date(value));
  }

  let observedEndedSessions: { courseId: string; count: number } | null = null;

  $effect(() => {
    if (!isCourseLoadedForThisPage || !isLiveCourse) return;

    const count = getPastLiveSessions(contentItems, $liveSessionClock).length;
    const previous = observedEndedSessions;
    observedEndedSessions = { courseId, count };
    const sessionJustEnded = previous?.courseId === courseId && count > previous.count;
    if (!sessionJustEnded || !$profile.id) return;

    void courseApi.refreshCourse(courseId, $profile.id);
  });

  $effect(() => {
    if (!canResolveNext || isFetching || !isNextRequested) return;

    hasHandledNext = true;
    const incompleteContent = getFirstIncompleteNavigableContent(courseApi.course);
    if (incompleteContent) {
      if (incompleteContent.type === ContentType.Lesson) {
        goto(`/courses/${courseId}/lessons/${incompleteContent.id}`);
      } else {
        goto(`/courses/${courseId}/exercises/${incompleteContent.id}`);
      }
    } else {
      goto(`/courses/${courseId}/lessons`, { replaceState: true });
    }
  });
</script>

<TemplateUpdateAlert />

{#if isCourseLoadedForThisPage && $isOrgStudent && $studentPreviewCourseId !== courseId && $currentOrg.id && $profile.id && !isNextRequested}
  {#key `${$currentOrg.id}:${$profile.id}:${courseId}`}
    <QuickReferenceLearner {courseId} />
  {/key}
{/if}

{#if isCourseLoadedForThisPage && $isOrgStudent && $studentPreviewCourseId !== courseId && $currentOrg.id && $profile.id && !isNextRequested && renewal?.status !== 'in_progress'}
  {#key `${$currentOrg.id}:${$profile.id}:${courseId}:${hasFinishedCourseContent}`}
    <TrainingFeedbackCard {courseId} retryPending={hasFinishedCourseContent} />
  {/key}
{/if}

{#if renewal?.status === 'in_progress' && !isNextRequested}
  {#key courseId}
    <RenewalDiagnosticLearner {courseId} sections={contentData.sections} />
  {/key}
{/if}

{#if renewal?.status === 'ready_to_start'}
  <section
    aria-labelledby="recertification-title"
    class="ui:bg-card ui:border-border mb-5 grid min-w-0 gap-4 rounded-xl border p-4 shadow-sm sm:p-5"
    data-testid="course-recertification-panel"
  >
    <div class="flex min-w-0 items-start gap-3">
      <span class="ui:bg-primary/10 ui:text-primary flex size-10 shrink-0 items-center justify-center rounded-full">
        <RotateCcwIcon class="size-5" aria-hidden="true" />
      </span>
      <div class="min-w-0 space-y-1">
        <h2 id="recertification-title" bind:this={renewalHeading} tabindex="-1" class="text-base font-semibold">
          {$t('enrollment.recertification.learner_title')}
        </h2>
        {#if renewal.expiredAt}
          <p class="ui:text-muted-foreground text-sm">
            {$t('enrollment.recertification.learner_expired_date', { date: renewalDate(renewal.expiredAt) })}
          </p>
        {/if}
      </div>
    </div>
    <p class="ui:text-muted-foreground text-sm leading-relaxed">
      {$t('enrollment.recertification.learner_description')}
    </p>
    {#if startFailureScope === renewalScope}
      <p class="ui:text-destructive text-sm" role="alert">{$t('enrollment.recertification.learner_start_failed')}</p>
    {/if}
    <div class="grid gap-2 sm:flex sm:flex-wrap">
      <Button
        class="min-h-11 w-full sm:w-auto"
        type="button"
        loading={startingScope === renewalScope}
        disabled={startingScope === renewalScope}
        onclick={startRenewal}
        testId="course-recertification-start"
      >
        {$t('enrollment.recertification.learner_start')}
      </Button>
      <Button class="min-h-11 w-full sm:w-auto" href="/lms/certificates" variant="ghost">
        {$t('enrollment.recertification.learner_certificates')}
      </Button>
    </div>
  </section>
{:else if renewal?.status === 'failed'}
  <div
    class="ui:border-border mb-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
    role="alert"
  >
    <p class="text-sm">{$t('enrollment.recertification.learner_check_failed')}</p>
    <Button
      class="min-h-11"
      type="button"
      variant="outline"
      onclick={() => {
        checkedRenewal = null;
        retryRenewal += 1;
      }}
    >
      {$t('enrollment.recertification.learner_retry')}
    </Button>
  </div>
{/if}

{#if isResolvingNext}
  <div class="flex justify-center py-16">
    <Spinner />
  </div>
{:else if contentLength > 0}
  <div
    class="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3 {canSearchContent ? 'max-sm:grid-cols-3 max-sm:gap-2' : ''}"
    role="region"
    aria-label={t.get('course.navItem.lessons.heading_v2')}
  >
    <div
      class="ui:border-border flex flex-col gap-1 rounded-lg border px-4 py-3 {canSearchContent ? 'max-sm:min-w-0 max-sm:px-2 max-sm:py-2' : ''}"
    >
      <div
        class="ui:text-muted-foreground flex items-center gap-2 text-xs font-medium {canSearchContent ? 'max-sm:flex-wrap max-sm:gap-1' : ''}"
      >
        <CourseContentIcon type={ContentType.Section} size={14} />
        <span>{$t('course.navItem.lessons.stats.sections')}</span>
      </div>
      <p class="text-2xl font-semibold tabular-nums">{sectionsTotal}</p>
    </div>
    <div
      class="ui:border-border flex flex-col gap-1 rounded-lg border px-4 py-3 {canSearchContent ? 'max-sm:min-w-0 max-sm:px-2 max-sm:py-2' : ''}"
    >
      <div
        class="ui:text-muted-foreground flex items-center gap-2 text-xs font-medium {canSearchContent ? 'max-sm:flex-wrap max-sm:gap-1' : ''}"
      >
        <CourseContentIcon type={ContentType.Lesson} size={14} />
        <span>{$t('course.navItem.lessons.stats.lessons')}</span>
      </div>
      <p class="text-2xl font-semibold tabular-nums">{lessonsTotal}</p>
    </div>
    <div
      class="ui:border-border flex flex-col gap-1 rounded-lg border px-4 py-3 {canSearchContent ? 'max-sm:min-w-0 max-sm:px-2 max-sm:py-2' : ''}"
    >
      <div
        class="ui:text-muted-foreground flex items-center gap-2 text-xs font-medium {canSearchContent ? 'max-sm:flex-wrap max-sm:gap-1' : ''}"
      >
        <CourseContentIcon type={ContentType.Exercise} size={14} />
        <span>{$t('course.navItem.lessons.stats.exercises')}</span>
      </div>
      <p class="text-2xl font-semibold tabular-nums">{exercisesTotal}</p>
    </div>
  </div>

  {#if isLiveCourse && !reorder}
    <PastSessionsSection {courseId} items={contentItems} />
  {/if}

  {#if reorder}
    <p class="text-center text-xs text-gray-400 italic dark:text-white">
      {$t('course.navItem.lessons.drag')}
    </p>
  {/if}

  {#snippet courseOutline()}
    {#if contentData.grouped}
      <div
        class="py-3"
        use:dndzone={{
          items: outline,
          type: OUTLINE_DND_TYPE,
          flipDurationMs: ROOT_FLIP_MS,
          dragDisabled: !reorder || isSavingOutline,
          dropTargetStyle: { border: '2px #1d4ed8 solid', 'border-style': 'dashed' }
        }}
        onconsider={handleRootConsider}
        onfinalize={handleRootFinalize}
      >
        {#each outline as entry (entry.id)}
          <div class={reorder ? 'cursor-grab active:cursor-grabbing' : ''} animate:flip={{ duration: ROOT_FLIP_MS }}>
            {#if entry.kind === 'section'}
              <ContentSectionList
                {reorder}
                sectionId={entry.section.id}
                dndType={OUTLINE_DND_TYPE}
                dropFromOthersDisabled={isDraggingSection || isSavingOutline}
                onZoneConsider={handleZoneConsider}
                onZoneFinalize={handleZoneFinalize}
              />
            {:else}
              <ContentList {reorder} standaloneItem={entry.item} />
            {/if}
          </div>
        {/each}
      </div>
    {:else}
      <ContentList {reorder} />
    {/if}
  {/snippet}

  {#if canSearchContent && courseApi.course}
    {#key `${$currentOrg.id}:${$profile.id}:${courseId}`}
      <LearnerContentSearch course={courseApi.course}>
        {@render courseOutline()}
      </LearnerContentSearch>
    {/key}
  {:else}
    {@render courseOutline()}
  {/if}
{:else}
  <Empty
    title={$t('course.navItem.lessons.body_header')}
    description={$isOrgStudent
      ? $t('course.navItem.lessons.student_body_content')
      : $t('course.navItem.lessons.body_content')}
    icon={BookOpenIcon}
    variant="page"
  />
{/if}
