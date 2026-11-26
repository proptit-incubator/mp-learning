<script lang="ts">
  import { untrack } from 'svelte';
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import * as UnderlineTabs from '@cio/ui/custom/underline-tabs';
  import { Button } from '@cio/ui/base/button';
  import { CoursesPage } from '$features/course/pages';
  import { CourseCardLoader } from '$features/course/components';
  import { profile } from '$lib/utils/store/user';
  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { CoursesApi } from '$features/course/api/courses.svelte';
  import { CourseSortBy, DEFAULT_COURSE_SORT } from '$features/course/utils/constants';
  import {
    isStudentCourseAssigned,
    isStudentCourseComplete,
    isStudentCourseOverdue
  } from '$features/course/utils/student-course-progress';
  import { studentCourseClock } from '$features/course/utils/student-course-clock';
  import { filterLearningCourses, prioritizeLearningCourses } from '../utils/learning-overview';

  const learningApi = new CoursesApi();
  let searchValue = $state('');
  let sortKey = $state<CourseSortBy>(DEFAULT_COURSE_SORT);
  let loadedOrganization = $state('');
  let hasLoaded = $state(false);
  const isLoading = $derived(!hasLoaded || learningApi.isLoading);
  const pendingCourses = $derived(learningApi.enrolledCourses.filter((course) => !isStudentCourseComplete(course)));
  const todoCourses = $derived(prioritizeLearningCourses(pendingCourses.filter(isStudentCourseAssigned)));
  const overdueCourses = $derived(todoCourses.filter((course) => isStudentCourseOverdue(course, $studentCourseClock)));
  const selfCourses = $derived(pendingCourses.filter((course) => !isStudentCourseAssigned(course)));
  const completedCourses = $derived(learningApi.enrolledCourses.filter(isStudentCourseComplete));
  const tabs = $derived([
    { label: $t('my_learning.tabs.todo'), value: 'todo', courses: todoCourses, empty: 'my_learning.todo_empty' },
    { label: $t('my_learning.tabs.self'), value: 'self', courses: selfCourses, empty: 'my_learning.self_empty' },
    {
      label: $t('my_learning.tabs.completed'),
      value: 'completed',
      courses: completedCourses,
      empty: 'my_learning.not_completed'
    }
  ]);
  const selectedTab = $derived(page.url.searchParams.get('tab') ?? 'todo');
  const activeTab = $derived(tabs.some((tab) => tab.value === selectedTab) ? selectedTab : 'todo');
  const overdueOnly = $derived(activeTab === 'todo' && page.url.searchParams.get('status') === 'overdue');
  const overdueHref = $derived(assignmentHref(true));
  const allAssignmentsHref = $derived(assignmentHref(false));

  $effect(() => {
    const organizationId = $currentOrg.id;
    if (!$profile.id || !organizationId || loadedOrganization === organizationId) return;

    loadedOrganization = organizationId;
    untrack(() => void loadCourses());
  });

  async function loadCourses() {
    hasLoaded = false;
    await learningApi.getEnrolledCourses();
    hasLoaded = true;
  }

  function changeTab(value: string) {
    if (value === activeTab) return;

    const destination = new URL(page.url);
    destination.searchParams.set('tab', value);
    destination.searchParams.delete('status');
    void goto(destination, { noScroll: true, keepFocus: true });
  }

  function assignmentHref(overdue: boolean) {
    const destination = new URL(page.url);
    destination.searchParams.set('tab', 'todo');
    if (overdue) destination.searchParams.set('status', 'overdue');
    else destination.searchParams.delete('status');

    return `${destination.pathname}${destination.search}${destination.hash}`;
  }
</script>

<UnderlineTabs.Root value={activeTab} onValueChange={changeTab}>
  <UnderlineTabs.List class="max-w-full overflow-x-auto">
    {#each tabs as tab (tab.value)}
      <UnderlineTabs.Trigger value={tab.value}>
        {tab.label}
        {#if !isLoading && learningApi.success && tab.courses.length > 0}
          <span class="ui:bg-muted ui:text-muted-foreground rounded-md px-1.5 py-0.5 text-[11px] tabular-nums">
            {tab.courses.length}
          </span>
        {/if}
      </UnderlineTabs.Trigger>
    {/each}
  </UnderlineTabs.List>
  {#each tabs as tab (tab.value)}
    {@const filteredCourses = tab.value === 'todo' && overdueOnly ? overdueCourses : tab.courses}
    <UnderlineTabs.Content value={tab.value}>
      {#if activeTab === tab.value}
        {#if isLoading}
          <div class="cards-container mt-4" aria-busy="true">
            <CourseCardLoader />
            <CourseCardLoader />
            <CourseCardLoader />
          </div>
        {:else if !learningApi.success}
          <div
            role="alert"
            class="ui:bg-danger-soft ui:text-danger-foreground flex flex-wrap items-center justify-between gap-3 rounded-xl p-4"
          >
            <p class="text-sm">{$t('mp_workspace.load_error')}</p>
            <Button variant="outline" size="sm" class="min-h-11" onclick={loadCourses}>
              {$t('mp_workspace.retry')}
            </Button>
          </div>
        {:else if overdueOnly && !filteredCourses.length}
          <div
            class="ui:bg-card flex flex-col items-start gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <p class="text-sm font-medium" role="status">{$t('my_learning.overdue_empty')}</p>
            <Button href={allAssignmentsHref} class="min-h-11" testId="my-learning-clear-overdue">
              {$t('my_learning.all_assignments')}
            </Button>
          </div>
        {:else if !filteredCourses.length}
          <div
            class="ui:bg-card flex flex-col items-start gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <p class="text-sm font-medium" role="status">{$t(tab.empty)}</p>
            <Button href="/lms/explore" class="min-h-11" testId="my-learning-open-library">
              {$t('lms_home.open_library')}
            </Button>
          </div>
        {:else}
          <CoursesPage
            bind:searchValue
            bind:sortKey
            courses={tab.value === 'todo' && sortKey === DEFAULT_COURSE_SORT
              ? filterLearningCourses(filteredCourses, searchValue, sortKey, true)
              : filterLearningCourses(filteredCourses, searchValue, sortKey)}
            emptyTitle={$t('mp_workspace.no_results')}
            emptyDescription={$t('mp_workspace.adjust_search')}
            isLMS={true}
          >
            {#snippet filterControls()}
              {#if tab.value === 'todo' && overdueOnly}
                <span
                  class="ui:bg-warning-soft ui:text-warning-foreground rounded-md px-2 py-1 text-xs font-medium"
                  role="status"
                >
                  {$t('my_learning.overdue_scope', { count: overdueCourses.length })}
                </span>
                <Button
                  href={allAssignmentsHref}
                  variant="ghost"
                  size="sm"
                  class="min-h-11"
                  testId="my-learning-clear-overdue"
                >
                  {$t('my_learning.all_assignments')}
                </Button>
              {:else if tab.value === 'todo' && overdueCourses.length}
                <Button
                  href={overdueHref}
                  variant="outline"
                  size="sm"
                  class="min-h-11"
                  testId="my-learning-filter-overdue"
                >
                  {$t('my_learning.overdue_filter', { count: overdueCourses.length })}
                </Button>
              {/if}
            {/snippet}
          </CoursesPage>
        {/if}
      {/if}
    </UnderlineTabs.Content>
  {/each}
</UnderlineTabs.Root>
