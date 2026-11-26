<script lang="ts">
  import { page } from '$app/state';
  import { tick } from 'svelte';
  import * as Table from '@cio/ui/base/table';
  import { Search } from '@cio/ui/custom/search';
  import { Button } from '@cio/ui/base/button';
  import * as Dialog from '@cio/ui/base/dialog';
  import { SvelteSet } from 'svelte/reactivity';
  import SquareIcon from '@lucide/svelte/icons/square';
  import SquareCheckIcon from '@lucide/svelte/icons/square-check';
  import { isMobileStore } from '@cio/ui/hooks/is-mobile.svelte';
  import * as Pagination from '@cio/ui/base/pagination';
  import { Empty } from '@cio/ui/custom/empty';
  import UserXIcon from '@lucide/svelte/icons/user-x';

  import { profile } from '$lib/utils/store/user';
  import { ROLE } from '@cio/utils/constants';
  import { currentOrg, studentPreviewCourseId } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { courseApi, attendanceApi } from '$features/course/api';
  import { getLectureNo } from '$features/course/utils/functions';
  import { getCourseContent } from '$features/course/utils/content';
  import { ContentType } from '@cio/utils/constants/content';
  import { flattenNavigableItems } from '@cio/utils/functions/course-progression';
  import { getLiveSessionPhase } from '@cio/utils/functions/live-session';
  import { ATTENDANCE_SELECTION_LIMIT } from '@cio/utils/validation/attendance';
  import { liveSessionClock } from '$features/course/utils/live-session-phase';
  import type { AttendanceSelectionResult } from '$features/course/utils/types';

  interface Props {
    courseId: string;
  }

  let { courseId }: Props = $props();

  const course = $derived(courseApi.course?.id === courseId ? courseApi.course : null);
  const canManageAttendance = $derived(course?.canManageAttendance === true && $studentPreviewCourseId !== courseId);
  const students = $derived(
    (course?.group?.members ?? []).filter((person) =>
      canManageAttendance
        ? !!person.profile && Number(person.roleId) === ROLE.STUDENT
        : !!person.profile && person.profileId === $profile.id
    )
  );

  let searchValue = $state('');
  let currentPage = $state(1);
  const pageSize = ATTENDANCE_SELECTION_LIMIT;
  const attendanceFilters = ['all', 'present', 'absent', 'not_recorded'] as const;
  type AttendanceFilter = (typeof attendanceFilters)[number];
  let selectedFilter = $state<AttendanceFilter>('all');
  let filterControls = $state<HTMLDivElement | null>(null);
  let saveFeedback = $state<{ name: string; status: 'present' | 'absent' | 'failed' } | null>(null);
  let selectionModeKey = $state('');
  const selectedIds = new SvelteSet<string>();
  let reviewOpen = $state(false);
  let selectionToggle = $state<HTMLElement | null>(null);
  let reviewButton = $state<HTMLElement | null>(null);
  let bulkFeedback = $state<{ outcome: AttendanceSelectionResult; count: number } | null>(null);

  const contentData = $derived(getCourseContent(course));
  const allLessons = $derived(
    flattenNavigableItems(contentData)
      .filter((item) => item.type === ContentType.Lesson)
      .map((lesson, index) => ({ lesson, number: getLectureNo(index + 1) }))
  );
  const requestedLessonIds = $derived(page.url.searchParams.getAll('lessonId'));
  const focusedLesson = $derived(
    canManageAttendance && course?.status === 'ACTIVE' && requestedLessonIds.length === 1
      ? allLessons.find(({ lesson }) => lesson.id === requestedLessonIds[0] && lesson.accessible !== false)
      : undefined
  );
  const lessonItems = $derived(focusedLesson ? [focusedLesson] : allLessons);
  const scopeKey = $derived(
    `${$currentOrg.id}:${$profile.id}:${courseId}:${course?.group?.id ?? ''}:${focusedLesson?.lesson.id ?? ''}:${canManageAttendance}`
  );
  let previousScope = '';

  $effect(() => {
    if (scopeKey === previousScope) return;

    previousScope = scopeKey;
    selectedFilter = 'all';
    searchValue = '';
    currentPage = 1;
    saveFeedback = null;
    bulkFeedback = null;
    clearSelection();
  });

  const attendanceLookup = $derived.by(() => {
    const lookup: Record<string, Record<string, boolean | null>> = {};

    for (const attendanceItem of course?.attendance ?? []) {
      const studentId = attendanceItem.studentId;
      const lessonId = attendanceItem.lessonId;

      if (!studentId || !lessonId) continue;

      if (!lookup[studentId]) {
        lookup[studentId] = {};
      }
      lookup[studentId][lessonId] = attendanceItem.isPresent;
    }
    return lookup;
  });

  function getAttendanceStatus(studentId: string, lessonId: string) {
    const isPresent = attendanceLookup[studentId]?.[lessonId];
    if (isPresent === true) return 'present';
    if (isPresent === false) return 'absent';

    return 'not_recorded';
  }

  const rosterCounts = $derived.by(() => {
    if (!focusedLesson) return null;

    const counts = { all: students.length, present: 0, absent: 0, not_recorded: 0 };
    for (const student of students) {
      counts[getAttendanceStatus(student.id, focusedLesson.lesson.id)]++;
    }
    return counts;
  });

  const searchedStudents = $derived.by(() => {
    const query = canManageAttendance ? searchValue.trim().toLowerCase() : '';
    return students.filter((student) => {
      if (query && !student.profile?.fullname?.toLowerCase().includes(query)) return false;

      return !focusedLesson || selectedFilter === 'all' || getAttendanceStatus(student.id, focusedLesson.lesson.id) === selectedFilter;
    });
  });
  const totalStudents = $derived(searchedStudents.length);
  const lastPage = $derived(Math.max(1, Math.ceil(totalStudents / pageSize)));
  const visiblePage = $derived(Math.min(currentPage, lastPage));
  const paginatedStudents = $derived(searchedStudents.slice((visiblePage - 1) * pageSize, visiblePage * pageSize));
  const canSelect = $derived(
    !!focusedLesson &&
    !course?.isTemplate &&
    !!$currentOrg.id &&
    course?.group?.organizationId === $currentOrg.id &&
    !!focusedLesson.lesson.callUrl?.trim() &&
    getLiveSessionPhase(focusedLesson.lesson, $liveSessionClock) === 'ended'
  );
  const eligibleStudents = $derived(
    canSelect && focusedLesson
      ? paginatedStudents.filter(
          (student) => getAttendanceStatus(student.id, focusedLesson!.lesson.id) === 'not_recorded' &&
          !attendanceApi.isPending(courseId, student.id, focusedLesson!.lesson.id)
        )
      : []
  );
  const selectionKey = $derived(
    JSON.stringify([
      scopeKey,
      focusedLesson?.lesson.title,
      focusedLesson?.lesson.lessonAt,
      focusedLesson?.lesson.sessionDurationMinutes,
      selectedFilter,
      searchValue.trim().toLowerCase(),
      visiblePage,
      eligibleStudents.map((student) => [student.id, student.profile?.fullname])
    ])
  );
  const selectionMode = $derived(canSelect && selectionModeKey === selectionKey);
  const selectedStudents = $derived(selectionMode ? eligibleStudents.filter((student) => selectedIds.has(student.id)) : []);

  $effect(() => {
    if (selectionModeKey && !selectionMode) clearSelection();
  });

  $effect(() => {
    if (currentPage > lastPage) currentPage = lastPage;
  });

  function selectFilter(filter: AttendanceFilter) {
    clearSelection();
    selectedFilter = selectedFilter === filter ? 'all' : filter;
    currentPage = 1;
    saveFeedback = null;
    bulkFeedback = null;
  }

  function handleSearchChange() {
    clearSelection();
    currentPage = 1;
    saveFeedback = null;
    bulkFeedback = null;
  }

  function handlePageChange(nextPage: number) {
    if (nextPage === visiblePage) return;

    clearSelection();
    currentPage = nextPage;
    bulkFeedback = null;
  }

  function clearSelection() {
    selectedIds.clear();
    selectionModeKey = '';
    reviewOpen = false;
  }

  function toggleSelectionMode() {
    if (attendanceApi.isRecordingSelection) return;

    bulkFeedback = null;
    saveFeedback = null;
    if (selectionMode) {
      clearSelection();
    } else if (canSelect && eligibleStudents.length) {
      selectedIds.clear();
      selectionModeKey = selectionKey;
    }
  }

  function toggleStudent(studentId: string) {
    if (!selectionMode || attendanceApi.isRecordingSelection || !eligibleStudents.some((student) => student.id === studentId)) return;

    if (selectedIds.has(studentId)) selectedIds.delete(studentId);
    else selectedIds.add(studentId);
  }

  function openReview() {
    if (selectionMode && selectedStudents.length && !attendanceApi.isRecordingSelection) reviewOpen = true;
  }

  async function cancelReview() {
    if (attendanceApi.isRecordingSelection) return;

    reviewOpen = false;
    await tick();
    reviewButton?.focus();
  }

  async function confirmSelection() {
    if (!reviewOpen || !selectionMode || !focusedLesson || !selectedStudents.length || attendanceApi.isRecordingSelection) return;

    const savedScope = scopeKey;
    const studentIds = selectedStudents.map((student) => student.id);
    const outcome = await attendanceApi.recordPresentSelection(courseId, { lessonId: focusedLesson.lesson.id, studentIds });
    if (scopeKey !== savedScope) return;

    clearSelection();
    bulkFeedback = { outcome, count: studentIds.length };
    await tick();
    if (selectionToggle && !selectionToggle.hasAttribute('disabled')) selectionToggle.focus();
    else filterControls?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
  }

  async function recordAttendance(event: MouseEvent, studentId: string, lessonId: string, isPresent: boolean) {
    const status = isPresent ? 'present' : 'absent';
    if (
      selectionMode ||
      attendanceApi.isRecordingSelection ||
      attendanceApi.isPending(courseId, studentId, lessonId) ||
      getAttendanceStatus(studentId, lessonId) === status
    ) return;

    const action = event.currentTarget as HTMLButtonElement;
    const hadFocus = document.activeElement === action;
    const savedScope = scopeKey;
    const name = students.find((student) => student.id === studentId)?.profile?.fullname ?? '';
    await attendanceApi.record({ courseId, studentId, lessonId, isPresent });
    if (!focusedLesson || scopeKey !== savedScope) return;

    if (attendanceApi.hasFailed(courseId, studentId, lessonId)) {
      saveFeedback = { name, status: 'failed' };
    } else if (getAttendanceStatus(studentId, lessonId) === status) {
      saveFeedback = { name, status };
    }

    await tick();
    if (hadFocus && !action.isConnected && document.activeElement === document.body && scopeKey === savedScope) {
      filterControls?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    }
  }
</script>

{#snippet attendanceCell(studentId: string, lessonId: string)}
  {@const status = getAttendanceStatus(studentId, lessonId)}
  {@const pending = attendanceApi.isPending(courseId, studentId, lessonId)}
  <div
    class="flex flex-col items-start gap-2"
    data-testid="attendance-cell"
    data-student-id={studentId}
    data-lesson-id={lessonId}
  >
    <span
      class="rounded-full px-2.5 py-1 text-xs font-semibold"
      class:ui:bg-muted={status === 'not_recorded'}
      class:ui:text-muted-foreground={status === 'not_recorded'}
      class:bg-emerald-100={status === 'present'}
      class:text-emerald-900={status === 'present'}
      class:bg-rose-100={status === 'absent'}
      class:text-rose-900={status === 'absent'}
      aria-live="polite"
      data-state={status}>{$t(`course.navItem.attendance.${status}`)}</span
    >
    {#if selectionMode}
      {@const eligibleStudent = eligibleStudents.find((student) => student.id === studentId)}
      {#if eligibleStudent}
        <Button
          size="sm"
          variant={selectedIds.has(studentId) ? 'secondary' : 'outline'}
          class="min-h-11"
          role="checkbox"
          aria-checked={selectedIds.has(studentId)}
          aria-label={$t('course.navItem.attendance.select_learner', { name: eligibleStudent.profile?.fullname ?? '' })}
          disabled={attendanceApi.isRecordingSelection}
          onclick={() => toggleStudent(studentId)}
        >
          {#if selectedIds.has(studentId)}
            <SquareCheckIcon />
          {:else}
            <SquareIcon />
          {/if}
          {$t(selectedIds.has(studentId) ? 'course.navItem.attendance.selected' : 'course.navItem.attendance.select')}
        </Button>
      {/if}
    {:else if canManageAttendance}
      <div class="flex flex-wrap gap-1.5">
        <Button
          size="sm"
          variant="outline"
          disabled={attendanceApi.isRecordingSelection || (!focusedLesson && (pending || status === 'present'))}
          aria-disabled={attendanceApi.isRecordingSelection || pending || status === 'present'}
          class={pending || status === 'present' ? 'min-h-11 opacity-50' : 'min-h-11'}
          onclick={(event) => recordAttendance(event, studentId, lessonId, true)}
          >{$t('course.navItem.attendance.present')}</Button
        >
        <Button
          size="sm"
          variant="outline"
          disabled={attendanceApi.isRecordingSelection || (!focusedLesson && (pending || status === 'absent'))}
          aria-disabled={attendanceApi.isRecordingSelection || pending || status === 'absent'}
          class={pending || status === 'absent' ? 'min-h-11 opacity-50' : 'min-h-11'}
          onclick={(event) => recordAttendance(event, studentId, lessonId, false)}
          >{$t('course.navItem.attendance.absent')}</Button
        >
      </div>
      {#if pending}
        <p role="status" class="ui:text-muted-foreground text-xs">{$t('course.navItem.attendance.saving')}</p>
      {:else if attendanceApi.hasFailed(courseId, studentId, lessonId)}
        <p role="alert" class="ui:text-destructive text-xs">{$t('course.navItem.attendance.save_failed')}</p>
      {/if}
    {/if}
  </div>
{/snippet}

{#if canManageAttendance}
  {#if requestedLessonIds.length > 0}
    <div
      class="ui:bg-muted flex flex-wrap items-center justify-between gap-3 rounded-lg p-3"
      data-testid="attendance-lesson-filter"
    >
      <div class="min-w-0 space-y-1" role="status">
        {#if focusedLesson}
          <p class="ui:text-muted-foreground text-xs">{$t('course.navItem.attendance.focused_lesson')}</p>
          <p class="text-sm font-semibold break-words">{focusedLesson.lesson.title}</p>
        {:else}
          <p class="text-sm">{$t('course.navItem.attendance.lesson_unavailable')}</p>
        {/if}
      </div>
      <Button href={`/courses/${courseId}/attendance`} variant="outline" size="sm" class="min-h-11" testId="attendance-show-all">
        {$t('course.navItem.attendance.show_all')}
      </Button>
    </div>
  {/if}
  {#if rosterCounts}
    <section class="ui:border-border space-y-3 rounded-lg border p-3" data-testid="attendance-summary">
      <div>
        <h2 class="text-sm font-semibold">{$t('course.navItem.attendance.roster_summary')}</h2>
        <p class="ui:text-muted-foreground text-xs">{$t('course.navItem.attendance.roster_scope')}</p>
      </div>
      <div
        bind:this={filterControls}
        class="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4"
        role="group"
        aria-label={$t('course.navItem.attendance.filter_status')}
      >
        {#each attendanceFilters as filter (filter)}
          <Button
            size="sm"
            variant={selectedFilter === filter ? (selectionMode ? 'secondary' : 'default') : 'outline'}
            aria-pressed={selectedFilter === filter}
            testId={`attendance-filter-${filter}`}
            class="min-h-11 w-full min-w-0 justify-between"
            onclick={() => selectFilter(filter)}
          >
            <span>{filter === 'all' ? $t('course.navItem.attendance.roster_total') : $t(`course.navItem.attendance.${filter}`)}</span>
            <span class="font-semibold tabular-nums" data-testid="attendance-filter-count">{rosterCounts[filter]}</span>
          </Button>
        {/each}
      </div>
      <div role="status" class="space-y-1 text-sm">
        <p class="ui:text-muted-foreground" data-testid="attendance-filter-results">
          {$t('course.navItem.attendance.filter_results', { count: totalStudents, total: rosterCounts.all })}
        </p>
        {#if saveFeedback?.status === 'failed'}
          <p class="ui:text-destructive">{saveFeedback.name}: {$t('course.navItem.attendance.save_failed')}</p>
        {:else if saveFeedback}
          <p data-testid="attendance-save-feedback">
            {$t('course.navItem.attendance.saved_for', { name: saveFeedback.name, status: $t(`course.navItem.attendance.${saveFeedback.status}`) })}
          </p>
        {/if}
        {#if bulkFeedback?.outcome === 'saved'}
          <p data-testid="attendance-selection-feedback">{$t('course.navItem.attendance.selection_saved', { count: bulkFeedback.count })}</p>
        {:else if bulkFeedback}
          <p role="alert" class="ui:text-destructive" data-testid="attendance-selection-feedback">
            {$t(bulkFeedback.outcome === 'conflict' ? 'course.navItem.attendance.selection_conflict' : 'course.navItem.attendance.selection_failed')}
          </p>
        {/if}
        {#if attendanceApi.isRecordingSelection && !reviewOpen}
          <p>{$t('course.navItem.attendance.saving')}</p>
        {/if}
      </div>
    </section>
  {/if}
  <section class="flex flex-col items-start justify-between gap-2 lg:flex-row lg:items-center">
    <p class="ui:text-muted-foreground text-sm">{$t(selectionMode ? 'course.navItem.attendance.selection_instructions' : 'course.navItem.attendance.instructions')}</p>
    <Search
      data-testid="attendance-student-search"
      class="min-h-11"
      placeholder={$t('course.navItem.attendance.search_students')}
      bind:value={searchValue}
      onValueChange={handleSearchChange}
    />
  </section>
  {#if canSelect}
    <div class="flex flex-wrap items-center justify-between gap-3">
      <Button
        bind:ref={selectionToggle}
        variant="outline"
        size="sm"
        class="min-h-11"
        aria-pressed={selectionMode}
        disabled={attendanceApi.isRecordingSelection || (!selectionMode && !eligibleStudents.length)}
        testId="attendance-selection-toggle"
        onclick={toggleSelectionMode}
      >
        {$t(selectionMode ? 'course.navItem.attendance.exit_selection' : 'course.navItem.attendance.enter_selection')}
      </Button>
      {#if selectionMode}
        <div class="flex flex-wrap items-center gap-2">
          <span role="status" class="text-sm" data-testid="attendance-selected-count">{$t('course.navItem.attendance.selected_count', { count: selectedStudents.length })}</span>
          <Button
            bind:ref={reviewButton}
            size="sm"
            class="min-h-11"
            disabled={!selectedStudents.length || attendanceApi.isRecordingSelection}
            testId="attendance-selection-review"
            onclick={openReview}
          >{$t('course.navItem.attendance.record_present')}</Button>
        </div>
      {/if}
    </div>
  {/if}
{/if}

<Dialog.Root
  open={reviewOpen && selectionMode}
  onOpenChange={(open) => {
    if (!open) void cancelReview();
  }}
>
  <Dialog.Content
    class="max-h-[85dvh] overflow-y-auto"
    showCloseButton={false}
    onEscapeKeydown={(event) => {
      if (attendanceApi.isRecordingSelection) event.preventDefault();
    }}
    onInteractOutside={(event) => {
      if (attendanceApi.isRecordingSelection) event.preventDefault();
    }}
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      if (selectionMode) reviewButton?.focus();
      else selectionToggle?.focus();
    }}
  >
    <Dialog.Header>
      <Dialog.Title>{$t('course.navItem.attendance.review_selection')}</Dialog.Title>
      <Dialog.Description>{$t('course.navItem.attendance.attendance_only')}</Dialog.Description>
    </Dialog.Header>
    <div class="min-w-0 space-y-3 text-sm">
      <p class="break-words"><span class="font-medium">{$t('course.navItem.attendance.lesson')}:</span> {focusedLesson?.lesson.title}</p>
      <p class="font-medium">{$t('course.navItem.attendance.selected_count', { count: selectedStudents.length })}</p>
      <ul class="ui:border-border divide-y rounded-lg border" data-testid="attendance-selection-names">
        {#each selectedStudents as student (student.id)}
          <li class="break-words px-3 py-2">{student.profile?.fullname}</li>
        {/each}
      </ul>
      {#if attendanceApi.isRecordingSelection}
        <p role="status">{$t('course.navItem.attendance.saving')}</p>
      {/if}
    </div>
    <Dialog.Footer>
      <Button size="sm" variant="outline" class="min-h-11" disabled={attendanceApi.isRecordingSelection} onclick={cancelReview}>
        {$t('common.cancel')}
      </Button>
      <Button size="sm" class="min-h-11" disabled={!selectedStudents.length || attendanceApi.isRecordingSelection} testId="attendance-selection-confirm" onclick={confirmSelection}>
        {$t('course.navItem.attendance.confirm_present')}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

<section class="my-2 space-y-4">
  {#if students.length === 0}
    <Empty title={$t('course.navItem.attendance.no_student')} icon={UserXIcon} variant="page" />
  {:else if totalStudents === 0}
    <Empty title={$t('course.navItem.attendance.no_matching_students')} icon={UserXIcon} variant="page" data-testid="attendance-no-matches" />
  {:else if isMobileStore.current}
    {#each paginatedStudents as student (student.id)}
      <section class="ui:border-border rounded-lg border p-3">
        <h3 class="font-semibold break-words">{student.profile?.fullname}</h3>
        {#each lessonItems as { lesson, number } (lesson.id)}
          <div class="ui:border-border mt-3 space-y-2 border-t pt-3">
            <p class="text-sm font-medium break-words">
              {$t('course.navItem.attendance.lesson')}
              {number} · {lesson.title}
            </p>
            {@render attendanceCell(student.id, lesson.id)}
          </div>
        {/each}
      </section>
    {/each}
  {:else}
    <div class="overflow-x-auto rounded-md border">
      <Table.Root>
        <Table.Header>
          <Table.Row>
            <Table.Head class="w-1/4">{$t('course.navItem.attendance.student')}</Table.Head>
            {#each lessonItems as { lesson, number } (lesson.id)}
              <Table.Head class="min-w-48 whitespace-normal">
                {$t('course.navItem.attendance.lesson')}
                {number}
                <span class="ui:text-muted-foreground block text-xs font-normal">{lesson.title}</span>
              </Table.Head>
            {/each}
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {#each paginatedStudents as student (student.id)}
            <Table.Row>
              <Table.Cell class="font-semibold whitespace-normal break-words">
                {student.profile?.fullname}
              </Table.Cell>
              {#each lessonItems as { lesson } (lesson.id)}
                <Table.Cell class="align-top">
                  {@render attendanceCell(student.id, lesson.id)}
                </Table.Cell>
              {/each}
            </Table.Row>
          {/each}
        </Table.Body>
      </Table.Root>
    </div>
  {/if}
  {#if canManageAttendance && totalStudents > 0}
    <div class="mt-4">
      <Pagination.Root
        count={totalStudents}
        perPage={pageSize}
        page={visiblePage}
        onPageChange={handlePageChange}
      >
        {#snippet children({ pages, currentPage: activePage })}
          <Pagination.Content class="flex-wrap justify-center">
            <Pagination.Item>
              <Pagination.PrevButton class="min-h-11 min-w-11" />
            </Pagination.Item>
            {#each pages as page (page.key)}
              {#if page.type === 'ellipsis'}
                <Pagination.Item>
                  <Pagination.Ellipsis />
                </Pagination.Item>
              {:else}
                <Pagination.Item>
                  <Pagination.Link {page} isActive={activePage === page.value} class="min-h-11 min-w-11">
                    {page.value}
                  </Pagination.Link>
                </Pagination.Item>
              {/if}
            {/each}
            <Pagination.Item>
              <Pagination.NextButton class="min-h-11 min-w-11" />
            </Pagination.Item>
          </Pagination.Content>
        {/snippet}
      </Pagination.Root>
    </div>
  {/if}
</section>
