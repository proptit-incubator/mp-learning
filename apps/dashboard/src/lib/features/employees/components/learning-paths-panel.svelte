<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import { Button } from '@cio/ui/base/button';
  import { Input } from '@cio/ui/base/input';
  import { Textarea } from '@cio/ui/base/textarea';
  import { CheckboxField } from '@cio/ui/custom/checkbox-field';
  import * as Field from '@cio/ui/base/field';
  import * as RadioGroup from '@cio/ui/base/radio-group';
  import * as Dialog from '@cio/ui/base/dialog';
  import * as DropdownMenu from '@cio/ui/base/dropdown-menu';
  import ArrowUpIcon from '@lucide/svelte/icons/arrow-up';
  import ArrowDownIcon from '@lucide/svelte/icons/arrow-down';
  import ChevronsUpIcon from '@lucide/svelte/icons/chevrons-up';
  import ChevronsDownIcon from '@lucide/svelte/icons/chevrons-down';
  import CheckIcon from '@lucide/svelte/icons/check';
  import PlusIcon from '@lucide/svelte/icons/plus';
  import Trash2Icon from '@lucide/svelte/icons/trash-2';
  import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
  import MoreHorizontalIcon from '@lucide/svelte/icons/more-horizontal';
  import { EmployeesApi } from '$features/employees/api/employees.svelte';
  import LearningPathEvaluationPanel from './learning-path-evaluation-panel.svelte';
  import LearningPathProgressPanel from './learning-path-progress-panel.svelte';
  import LearningPathLifecycle from './learning-path-lifecycle.svelte';
  import LearningPathRoleRules from './learning-path-role-rules.svelte';
  import LearningPathRolloutPreview from './learning-path-rollout-preview.svelte';
  import { isRolloutBlocked, rolloutSignature } from '../utils/learning-path-rollout';
  import type { LearningPaths } from '../utils/types';
  import SectionCard from '$features/ui/section-card.svelte';
  import { getIntlLocale } from '$lib/utils/functions/intl-locale';
  import { DebouncedSearch } from '$lib/utils/functions/debounced-search.svelte';
  import { t } from '$lib/utils/functions/translations';
  import { classroomio } from '$lib/utils/services/api';
  import { currentOrg } from '$lib/utils/store/org';

  const pathsApi = classroomio['learning-paths'];
  type Choice = { id: string; label: string };
  type CourseChoice = Choice & { required: boolean };
  type AssignmentReview = {
    orgId: string;
    pathId: string;
    pathTitle: string;
    basedOnTitle: string | null;
    contentSignature: string;
    employees: Choice[];
    dateInput: string;
    deadline: string | null;
  };

  let courseOptions = $state<{ id: string; title: string }[]>([]);
  let courseLoading = $state(true);
  let courseError = $state(false);
  let courseSearchSequence = 0;
  let visibleCourseCount = $state(5);
  let courseAnnouncement = $state('');
  const pendingCourseMenuActions = new Map<string, 'first' | 'last' | 'remove'>();
  const courseActionClass = 'min-h-11 min-w-11 ui:rounded-md ui:bg-transparent ui:shadow-none ui:hover:bg-accent';
  const employeesApi = new EmployeesApi();
  let paths = $state<LearningPaths>([]);
  const activePaths = $derived(paths.filter(({ archivedAt }) => !archivedAt));
  let chosenCourses = $state<CourseChoice[]>([]);
  let chosenEmployees = $state<Choice[]>([]);
  const courseSearch = new DebouncedSearch({ onApply: () => void findCourses() });
  const courseSearchPending = $derived(courseLoading || courseSearch.draft.trim() !== courseSearch.applied);
  let courseSearchInput = $state<HTMLInputElement | null>(null);
  let employeeSearch = $state('');
  let scenarioSearch = $state('');
  let scenarioOptions = $state<{ id: string; title: string }[]>([]);
  let selectedScenario = $state<{ id: string; title: string } | null>(null);
  let scenarioLoading = $state(false);
  let scenarioError = $state(false);
  let scenarioOpen = $state(false);
  let scenarioLoaded = false;
  let scenarioSearchSequence = 0;
  const scenarioChoices = $derived(
    selectedScenario && !scenarioOptions.some(({ id }) => id === selectedScenario?.id)
      ? [selectedScenario, ...scenarioOptions]
      : scenarioOptions
  );
  let roles = $state<{ id: string; name: string }[]>([]);
  let roleId = $state('');
  let rolePreview = $state<{
    employees: Choice[];
    page: number;
    pageSize: number;
    total: number;
    hasMore: boolean;
  } | null>(null);
  let loadingRole = $state(false);
  let roleError = $state(false);
  let roleSequence = 0;
  const combinedTargetCount = $derived(
    new Set([...chosenEmployees, ...(rolePreview?.employees ?? [])].map(({ id }) => id)).size
  );
  const addedRoleTargets = $derived(combinedTargetCount - chosenEmployees.length);
  let title = $state('');
  let titleInput = $state<HTMLInputElement | null>(null);
  let successHeading = $state<HTMLElement | null>(null);
  let createdPath = $state<{ id: string; title: string } | null>(null);
  let handoffError = $state(false);
  let versionSource = $state<{ id: string; title: string; missing: number } | null>(null);
  let acceptedMissing = $state(false);
  const canSaveVersion = $derived(!versionSource?.missing || acceptedMissing);

  async function useAsTemplate(id: string) {
    const path = paths.find((item) => item.id === id);
    if (!path || saving) return;

    const available = path.courses.flatMap((item) =>
      item.courseId && item.title ? [{ id: item.courseId, label: item.title, required: item.required }] : []
    );
    const scenario =
      path.practiceScenarioId && path.practiceScenarioTitle
        ? { id: path.practiceScenarioId, title: path.practiceScenarioTitle }
        : null;
    versionSource = {
      id,
      title: path.title,
      missing: path.courses.length - available.length + Number(Boolean(path.practiceScenarioId && !scenario))
    };
    acceptedMissing = false;
    title = $t('learning_paths.version.copy_title', { title: path.title }).slice(0, 160);
    description = path.description;
    sequential = path.sequential;
    pendingCourseMenuActions.clear();
    chosenCourses = available;
    selectedScenario = scenario;
    scenarioOpen = Boolean(scenario);
    if (scenarioOpen && !scenarioLoaded) void findScenarios();
    createdPath = null;
    handoffError = false;
    courseAnnouncement = '';
    createMessage = '';
    await tick();
    document.getElementById('path-create')?.scrollIntoView({ block: 'start' });
    titleInput?.focus();
  }
  let description = $state('');
  let sequential = $state(true);
  let pathId = $state('');
  let dueDate = $state('');
  let loading = $state(true);
  let loadSequence = 0;
  let disposed = false;
  let saving = $state(false);
  let loadError = $state(false);
  let createMessage = $state<'create_error' | 'stale_courses' | 'stale_scenario' | ''>('');
  let saveMessage = $state<'assign_error' | ''>('');
  let assignmentResult = $state<{ assigned: number; existing: number } | null>(null);
  let assignmentOrgId = $state('');
  let assignmentReview = $state<AssignmentReview | null>(null);
  let reviewOpen = $state(false);
  let reviewTrigger = $state<HTMLElement | null>(null);
  let reviewHeading = $state<HTMLElement | null>(null);
  let assignmentPathSelect: HTMLSelectElement;
  const selectedPath = $derived(
    assignmentOrgId === $currentOrg.id ? activePaths.find((path) => path.id === pathId) : undefined
  );
  const contentBlocked = $derived(!selectedPath || isRolloutBlocked(selectedPath));
  const canReviewAssignment = $derived(
    Boolean(assignmentOrgId && assignmentOrgId === $currentOrg.id && selectedPath) &&
      !contentBlocked &&
      chosenEmployees.length > 0 &&
      chosenEmployees.length <= 500 &&
      !loading &&
      !loadError &&
      !saving
  );
  const reviewIsCurrent = $derived(
    assignmentReview !== null &&
      assignmentReview.orgId === assignmentOrgId &&
      assignmentReview.orgId === $currentOrg.id &&
      selectedPath !== undefined &&
      assignmentReview.pathId === selectedPath.id &&
      assignmentReview.contentSignature === rolloutSignature(selectedPath) &&
      assignmentReview.dateInput === dueDate &&
      assignmentReview.employees.length === chosenEmployees.length &&
      assignmentReview.employees.every(
        (employee, index) =>
          employee.id === chosenEmployees[index].id && employee.label === chosenEmployees[index].label
      )
  );
  const requiredCount = $derived(chosenCourses.filter((course) => course.required).length);
  const canCreate = $derived(
    Boolean(assignmentOrgId && assignmentOrgId === $currentOrg.id && title.trim()) &&
      requiredCount > 0 &&
      chosenCourses.length <= 50 &&
      canSaveVersion &&
      !loading &&
      !saving
  );
  const createStatus = $derived.by(() => {
    if (saving) return 'learning_paths.builder.saving';
    if (loading || !assignmentOrgId || assignmentOrgId !== $currentOrg.id) return 'learning_paths.builder.loading';
    if (!title.trim()) return 'learning_paths.builder.need_title';
    if (!chosenCourses.length) return 'learning_paths.builder.need_courses';
    if (!requiredCount) return 'learning_paths.builder.need_required';
    if (chosenCourses.length > 50) return 'learning_paths.builder.need_limit';
    if (!canSaveVersion) return 'learning_paths.builder.need_review';

    return 'learning_paths.builder.ready';
  });
  const offeredEmployees = $derived(
    (employeesApi.roster?.rows ?? [])
      .filter((employee) => ['DRAFT', 'INVITED', 'ACTIVE'].includes(employee.status))
      .filter((employee) => !chosenEmployees.some(({ id }) => id === employee.id))
  );

  $effect(() => {
    const orgId = $currentOrg.id;
    if (!orgId || assignmentOrgId) return;

    assignmentOrgId = orgId;
    void load();
    void findCourses();
    void loadRoles();
  });

  onDestroy(() => {
    disposed = true;
    loadSequence++;
    courseSearchSequence++;
    scenarioSearchSequence++;
    courseSearch.destroy();
  });

  async function load() {
    if (disposed || assignmentOrgId !== $currentOrg.id) return;

    const request = ++loadSequence;
    loading = true;
    loadError = false;
    try {
      const response = await pathsApi.$get();
      const result = await response.json();
      if (request !== loadSequence || assignmentOrgId !== $currentOrg.id) return;

      if (result.success) {
        paths = result.data;
        if (pathId && !result.data.some((path) => path.id === pathId && !path.archivedAt)) pathId = '';
      }
      loadError = !result.success;
    } catch {
      if (request === loadSequence) loadError = true;
    } finally {
      if (request === loadSequence) loading = false;
    }
  }

  async function findCourses() {
    const orgId = assignmentOrgId;
    if (!orgId || disposed || orgId !== $currentOrg.id) return;

    const request = ++courseSearchSequence;
    const search = courseSearch.takePending();
    visibleCourseCount = 5;
    courseLoading = true;
    courseError = false;
    try {
      const response = await pathsApi.courses.$get({ query: { search } });
      const result = await response.json();
      if (request !== courseSearchSequence || orgId !== $currentOrg.id || search !== courseSearch.applied) return;

      courseOptions = result.success ? result.data : [];
      courseError = !result.success;
    } catch {
      if (request !== courseSearchSequence || orgId !== $currentOrg.id || search !== courseSearch.applied) return;

      courseOptions = [];
      courseError = true;
    } finally {
      if (request === courseSearchSequence && orgId === $currentOrg.id) courseLoading = false;
    }
  }

  function searchCoursesOnEnter(event: KeyboardEvent) {
    if (event.key !== 'Enter' || event.isComposing) return;

    event.preventDefault();
    void findCourses();
  }

  function addCourse(course: { id: string; title: string }) {
    if (saving || chosenCourses.length >= 50 || chosenCourses.some(({ id }) => id === course.id)) return;

    chosenCourses = [...chosenCourses, { id: course.id, label: course.title, required: true }];
    courseAnnouncement = $t('learning_paths.builder.added_announcement', { title: course.title });
  }

  async function removeCourse(course: CourseChoice, index: number) {
    if (saving) return;

    chosenCourses = chosenCourses.filter(({ id }) => id !== course.id);
    courseAnnouncement = $t('learning_paths.builder.removed_announcement', { title: course.label });
    const next = chosenCourses[index];
    await tick();
    focusCourseMenuTarget(next ? document.getElementById(`path-required-${next.id}`) : courseSearchInput);
  }

  async function toggleScenario() {
    scenarioOpen = !scenarioOpen;
    if (scenarioOpen && !scenarioLoaded && !scenarioLoading) await findScenarios();
  }

  async function findScenarios() {
    const orgId = assignmentOrgId;
    if (!orgId || disposed || orgId !== $currentOrg.id) return;

    const request = ++scenarioSearchSequence;
    scenarioLoading = true;
    scenarioError = false;
    try {
      const response = await pathsApi['practice-scenarios'].$get({ query: { search: scenarioSearch.trim() } });
      const result = await response.json();
      if (request !== scenarioSearchSequence || orgId !== $currentOrg.id) return;

      scenarioOptions = result.success ? result.data : [];
      scenarioError = !result.success;
      scenarioLoaded = result.success;
    } catch {
      if (request !== scenarioSearchSequence || orgId !== $currentOrg.id) return;

      scenarioError = true;
      scenarioOptions = [];
    } finally {
      if (request === scenarioSearchSequence && orgId === $currentOrg.id) scenarioLoading = false;
    }
  }

  async function moveCourse(index: number, offset: number, fromMenu = false) {
    const courses = [...chosenCourses];
    const target = index + offset;
    if (saving || target === index || target < 0 || target >= courses.length) return;

    const [course] = courses.splice(index, 1);
    courses.splice(target, 0, course);
    chosenCourses = courses;
    courseAnnouncement = $t('learning_paths.builder.moved_announcement', {
      title: course.label,
      position: target + 1
    });
    await tick();
    if (fromMenu) {
      focusCourseMenuTarget(document.getElementById(`path-actions-${course.id}`));
      return;
    }

    const direction = target === 0 ? 'down' : target === courses.length - 1 ? 'up' : offset < 0 ? 'up' : 'down';
    document.getElementById(`path-${direction}-${course.id}`)?.focus();
  }

  function focusCourseMenuTarget(target: HTMLElement | null) {
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  }

  function preventCourseMenuAutoFocus(courseId: string, event: Event) {
    if (pendingCourseMenuActions.has(courseId)) event.preventDefault();
  }

  async function finishCourseMenuAction(courseId: string, open: boolean) {
    if (open || !pendingCourseMenuActions.has(courseId)) return;

    await tick();
    const action = pendingCourseMenuActions.get(courseId);
    pendingCourseMenuActions.delete(courseId);
    const index = chosenCourses.findIndex(({ id }) => id === courseId);
    if (!action || index < 0 || saving || disposed) return;

    if (action === 'remove') await removeCourse(chosenCourses[index], index);
    else await moveCourse(index, action === 'first' ? -index : chosenCourses.length - 1 - index, true);
  }

  async function createPath(event: SubmitEvent) {
    event.preventDefault();
    if (!canCreate || disposed || assignmentOrgId !== $currentOrg.id) return;

    const orgId = assignmentOrgId;
    saving = true;
    createMessage = '';
    try {
      const courses = chosenCourses.map(({ id, required }) => ({ courseId: id, required }));
      const response = await pathsApi.$post({
        json: {
          title: title.trim(),
          description: description.trim(),
          sequential,
          courses,
          practiceScenarioId: selectedScenario?.id ?? null,
          basedOnPathId: versionSource?.id
        }
      });
      const result = await response.json();
      if (disposed || orgId !== $currentOrg.id) return;

      if (!result.success) {
        if ('field' in result && result.field === 'courses') {
          createMessage = 'stale_courses';
          await tick();
          document.getElementById('path-course-error')?.focus();
          await findCourses();
        } else if ('field' in result && result.field === 'practiceScenarioId') {
          createMessage = 'stale_scenario';
          scenarioOpen = true;
          await tick();
          document.getElementById('path-scenario-error')?.focus();
          await findScenarios();
        } else createMessage = 'create_error';
        return;
      }

      createdPath = { id: result.data.id, title: title.trim() };
      handoffError = false;
      title = '';
      versionSource = null;
      acceptedMissing = false;
      description = '';
      sequential = true;
      pendingCourseMenuActions.clear();
      chosenCourses = [];
      selectedScenario = null;
      scenarioOpen = false;
      courseAnnouncement = '';
      await load();
      await tick();
      successHeading?.focus();
    } catch {
      if (!disposed && orgId === $currentOrg.id) createMessage = 'create_error';
    } finally {
      saving = false;
    }
  }

  async function startAnotherPath() {
    createdPath = null;
    handoffError = false;
    createMessage = '';
    await tick();
    titleInput?.focus();
  }

  async function continueToAssignment() {
    if (!createdPath || saving || loading) return;

    const id = createdPath.id;
    handoffError = false;
    if (loadError || !activePaths.some((path) => path.id === id)) await load();
    if (disposed || createdPath?.id !== id || assignmentOrgId !== $currentOrg.id) return;

    if (loadError || !activePaths.some((path) => path.id === id)) {
      handoffError = true;
      return;
    }

    pathId = id;
    assignmentResult = null;
    await tick();
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    if (disposed || pathId !== id) return;

    assignmentPathSelect?.focus({ preventScroll: true });
    assignmentPathSelect?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  }

  async function loadRoles() {
    try {
      const response = await pathsApi.roles.$get();
      const result = await response.json();
      if (result.success) roles = result.data;
    } catch {
      roleError = true;
    }
  }

  function resetRolePreview() {
    roleSequence++;
    rolePreview = null;
    roleError = false;
    loadingRole = false;
  }

  async function previewRole(page: number) {
    const request = ++roleSequence;
    const targetRole = roleId;
    if (!targetRole) return;

    loadingRole = true;
    roleError = false;
    try {
      const response = await pathsApi['role-targets'].$get({ query: { roleId: targetRole, page: String(page) } });
      const result = await response.json();
      if (request !== roleSequence) return;

      if (result.success) {
        const employees = result.data.employees.map((employee) => ({
          id: employee.id,
          label: employee.fullname + ' (' + employee.employeeCode + ')'
        }));
        rolePreview = {
          employees,
          page: result.data.page,
          pageSize: result.data.pageSize,
          total: result.data.total,
          hasMore: result.data.hasMore
        };
      } else {
        roleError = true;
      }
    } catch {
      if (request === roleSequence) roleError = true;
    } finally {
      if (request === roleSequence) loadingRole = false;
    }
  }

  function selectRolePreview() {
    if (!rolePreview || loadingRole || addedRoleTargets === 0 || combinedTargetCount > 500) return;

    chosenEmployees = [
      ...new Map([...chosenEmployees, ...rolePreview.employees].map((employee) => [employee.id, employee])).values()
    ];
  }

  async function findEmployees(event: SubmitEvent) {
    event.preventDefault();
    employeesApi.search = employeeSearch.trim();
    employeesApi.page = 1;
    await employeesApi.load();
  }

  async function reviewAssignment(event: SubmitEvent) {
    event.preventDefault();
    if (!canReviewAssignment || !selectedPath || reviewOpen) return;

    const selectedId = selectedPath.id;
    const dateInput = dueDate;
    const employees = chosenEmployees.map(({ id, label }) => ({ id, label }));
    const date = dueDate ? new Date(dueDate) : null;
    if (date && !Number.isFinite(date.getTime())) {
      saveMessage = 'assign_error';
      return;
    }

    const deadline = date?.toISOString() ?? null;
    await load();
    if (
      disposed ||
      !canReviewAssignment ||
      !selectedPath ||
      selectedPath.id !== selectedId ||
      dueDate !== dateInput ||
      employees.length !== chosenEmployees.length ||
      !employees.every(
        ({ id, label }, index) => id === chosenEmployees[index].id && label === chosenEmployees[index].label
      )
    ) {
      return;
    }

    assignmentReview = {
      orgId: assignmentOrgId,
      pathId: selectedPath.id,
      pathTitle: selectedPath.title,
      basedOnTitle: selectedPath.basedOnTitle ?? null,
      contentSignature: rolloutSignature(selectedPath),
      employees,
      dateInput,
      deadline
    };
    if (saveMessage === 'assign_error') saveMessage = '';
    reviewOpen = true;
  }

  function handleReviewOpenChange(open: boolean) {
    if (!saving) reviewOpen = open;
  }

  function focusReview(event: Event) {
    event.preventDefault();
    reviewHeading?.focus();
  }

  async function restoreAssignmentFocus(event: Event) {
    event.preventDefault();
    await tick();
    if (canReviewAssignment) reviewTrigger?.focus();
    else assignmentPathSelect?.focus();
  }

  function formatReviewDeadline(deadline: string) {
    return new Intl.DateTimeFormat(getIntlLocale(), {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Ho_Chi_Minh'
    }).format(new Date(deadline));
  }

  async function assign() {
    const review = assignmentReview;
    if (!reviewOpen || !review || !reviewIsCurrent || !canReviewAssignment) return;

    saving = true;
    saveMessage = '';
    assignmentResult = null;
    try {
      await load();
      if (disposed || !reviewIsCurrent || contentBlocked || loading || loadError) return;

      const employeeIds = review.employees.map(({ id }) => id);
      const response = await pathsApi[':pathId'].assign.$post({
        param: { pathId: review.pathId },
        json: { dueDate: review.deadline, employeeIds }
      });
      const result = await response.json();
      if (!result.success) {
        saveMessage = 'assign_error';
        await load();
        return;
      }

      assignmentResult = result.data;
      chosenEmployees = [];
      reviewOpen = false;
    } catch {
      saveMessage = 'assign_error';
    } finally {
      saving = false;
    }
  }
</script>

<nav class="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1" aria-label={$t('learning_paths.lifecycle.quick_links')}>
  <Button href="#path-create" class="min-h-10">{$t('learning_paths.lifecycle.jump_create')}</Button>
  <Button href="#path-assign" variant="outline" class="min-h-10">{$t('learning_paths.lifecycle.jump_assign')}</Button>
  <div class="flex min-w-0 flex-wrap items-center gap-x-3">
    <a class="ui:text-muted-foreground ui:hover:text-foreground py-2 text-sm underline-offset-4 hover:underline" href="#path-manage">
      {$t('learning_paths.lifecycle.jump_manage')}
    </a>
    <a class="ui:text-muted-foreground ui:hover:text-foreground py-2 text-sm underline-offset-4 hover:underline" href="#path-rules">
      {$t('learning_paths.lifecycle.jump_rules')}
    </a>
    <a class="ui:text-muted-foreground ui:hover:text-foreground py-2 text-sm underline-offset-4 hover:underline" href="#path-progress">
      {$t('learning_paths.lifecycle.jump_progress')}
    </a>
    <a class="ui:text-muted-foreground ui:hover:text-foreground py-2 text-sm underline-offset-4 hover:underline" href="#path-evaluation">
      {$t('learning_paths.evaluation.shortcut')}
    </a>
  </div>
</nav>
<div class="grid min-w-0 items-start gap-6">
  {#if loadError}
    <div role="alert" class="ui:bg-warning-soft ui:text-warning-foreground flex flex-wrap items-center gap-2 rounded-lg p-3 text-sm">
      {$t('learning_paths.admin.load_error')}
      <Button type="button" variant="outline" size="sm" onclick={load}>{$t('mp_workspace.retry')}</Button>
    </div>
  {/if}
  <section id="path-create" class="ui:bg-card ui:border-border min-w-0 scroll-mt-20 rounded-xl border">
    <header class="ui:border-border space-y-1 border-b px-4 py-5 sm:px-6">
      <h2 class="text-xl font-semibold tracking-tight">{$t('learning_paths.admin.create_title')}</h2>
      <p class="ui:text-muted-foreground max-w-prose text-sm leading-relaxed">{$t('learning_paths.create_help')}</p>
    </header>
    {#if createdPath}
      <div class="grid gap-4 p-4 sm:p-6" data-testid="learning-path-create-success">
        <div class="ui:bg-success-soft ui:text-success-foreground flex min-w-0 items-start gap-3 rounded-lg p-4" role="status">
          <CheckIcon class="mt-0.5 size-5 shrink-0" />
          <div class="min-w-0 space-y-1">
            <h3 bind:this={successHeading} tabindex="-1" class="font-semibold">{$t('learning_paths.admin.created')}</h3>
            <p class="font-medium [overflow-wrap:anywhere]">{createdPath.title}</p>
            <p class="text-sm">{$t('learning_paths.builder.created_help')}</p>
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          <Button
            type="button"
            class="min-h-11"
            testId="learning-path-continue-to-assignment"
            disabled={saving || loading}
            onclick={continueToAssignment}
          >
            {$t('learning_paths.builder.continue_assignment')}
          </Button>
          <Button type="button" variant="outline" class="min-h-11" disabled={saving} onclick={startAnotherPath}>
            {$t('learning_paths.builder.create_another')}
          </Button>
        </div>
        {#if handoffError}
          <p role="alert" class="ui:bg-warning-soft ui:text-warning-foreground rounded-lg p-3 text-sm">
            {$t('learning_paths.builder.handoff_error')}
          </p>
        {/if}
      </div>
    {:else}
      <form onsubmit={createPath} class="min-w-0" aria-busy={saving}>
        <fieldset class="grid min-w-0 gap-6 p-4 sm:p-6" disabled={saving}>
          {#if versionSource}
            <div
              class="ui:bg-info-soft ui:text-info-foreground grid gap-2 rounded-lg p-3 text-sm"
              role="status"
              data-testid="learning-path-version-source"
            >
              <p class="font-medium [overflow-wrap:anywhere]">{$t('learning_paths.version.based_on', { title: versionSource.title })}</p>
              <p>{$t('learning_paths.version.independent')}</p>
              {#if versionSource.missing}
                <p>{$t('learning_paths.version.missing', { count: versionSource.missing })}</p>
                <CheckboxField
                  bind:checked={acceptedMissing}
                  testId="learning-path-version-accept-missing"
                  label={$t('learning_paths.version.accept_missing')}
                />
              {/if}
            </div>
          {/if}
          <Field.Group class="min-w-0 gap-4">
            <Field.Set class="min-w-0">
              <Field.Legend>{$t('learning_paths.builder.details')}</Field.Legend>
              <Field.Group class="gap-4">
                <Field.Field>
                  <Field.Label for="learning-path-name" required>{$t('learning_paths.admin.title')}</Field.Label>
                  <Input
                    id="learning-path-name"
                    data-testid="learning-path-title"
                    bind:ref={titleInput}
                    bind:value={title}
                    class="min-h-11"
                    placeholder={$t('learning_paths.builder.title_placeholder')}
                    required
                    maxlength={160}
                  />
                </Field.Field>
                <Field.Field>
                  <Field.Label for="learning-path-description">{$t('learning_paths.builder.description_optional')}</Field.Label>
                  <Textarea id="learning-path-description" bind:value={description} maxlength={2000} rows={2} />
                </Field.Field>
              </Field.Group>
            </Field.Set>
          </Field.Group>

          <div class="curriculum-layout ui:border-border min-w-0 space-y-4 border-t pt-5">
            <div class="flex min-w-0 flex-wrap items-start justify-between gap-3">
              <div class="min-w-0 space-y-1">
                <h3 class="text-base font-semibold">{$t('learning_paths.builder.curriculum')}</h3>
                <p class="ui:text-muted-foreground text-sm">{$t('learning_paths.builder.curriculum_help')}</p>
              </div>
              <div class="flex flex-wrap items-center gap-2 text-xs font-medium" data-testid="learning-path-builder-counts" aria-live="polite">
                <span class="ui:bg-muted rounded-md px-2.5 py-1.5">{$t('learning_paths.builder.selected_count', { count: chosenCourses.length })}</span>
                <span class="ui:bg-primary/10 ui:text-primary rounded-md px-2.5 py-1.5">{$t('learning_paths.rollout.required_count', { count: requiredCount })}</span>
                <span class="ui:bg-muted rounded-md px-2.5 py-1.5">{$t('learning_paths.rollout.optional_count', { count: chosenCourses.length - requiredCount })}</span>
              </div>
            </div>
            <p class="sr-only" role="status">{courseAnnouncement}</p>
            <div class="grid min-w-0 items-start gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,23rem),1fr))]">
              <section class="ui:border-border min-w-0 space-y-3 rounded-lg border p-3 sm:p-4" aria-labelledby="path-discovery-heading">
                <div class="space-y-1">
                  <h4 id="path-discovery-heading" class="font-semibold">{$t('learning_paths.builder.find_courses')}</h4>
                  <p class="ui:text-muted-foreground text-sm">{$t('learning_paths.builder.eligible_courses')}</p>
                </div>
                <div class="flex min-w-0 items-end gap-2">
                  <Field.Field class="min-w-0 flex-1">
                    <Field.Label for="path-course-search">{$t('learning_paths.admin.search_courses')}</Field.Label>
                    <Input
                      id="path-course-search"
                      type="search"
                      bind:ref={courseSearchInput}
                      value={courseSearch.draft}
                      oninput={(event) => courseSearch.input(event.currentTarget.value)}
                      onkeydown={searchCoursesOnEnter}
                      maxlength={120}
                      data-testid="learning-path-course-search"
                      class="min-h-11"
                      placeholder={$t('learning_paths.builder.search_placeholder')}
                      autocomplete="off"
                    />
                  </Field.Field>
                  <Button type="button" size="sm" variant="outline" class="min-h-11" testId="learning-path-find-courses" onclick={findCourses}>
                    {$t('learning_paths.admin.search')}
                  </Button>
                </div>
                {#if courseSearchPending}
                  <p role="status" class="ui:text-muted-foreground rounded-lg border border-dashed p-4 text-sm">{$t('learning_paths.builder.searching')}</p>
                {:else if courseError}
                  <div class="ui:bg-warning-soft ui:text-warning-foreground space-y-2 rounded-lg p-3 text-sm" role="alert">
                    <p>{$t('learning_paths.builder.course_error')}</p>
                    <Button type="button" variant="outline" class="min-h-10" onclick={findCourses}>{$t('mp_workspace.retry')}</Button>
                  </div>
                {:else if !courseOptions.length}
                  <p class="ui:text-muted-foreground rounded-lg border border-dashed p-4 text-sm" role="status">
                    {$t(courseSearch.applied ? 'learning_paths.builder.no_results' : 'learning_paths.builder.no_courses')}
                  </p>
                {:else}
                  <p class="ui:text-muted-foreground text-xs" role="status">
                    {$t(courseOptions.length === 25 ? 'learning_paths.builder.result_limit' : 'learning_paths.builder.result_count', { count: courseOptions.length })}
                  </p>
                  <ul class="grid gap-2" aria-busy={courseSearchPending}>
                    {#each courseOptions.slice(0, visibleCourseCount) as course (course.id)}
                      {@const selected = chosenCourses.some(({ id }) => id === course.id)}
                      <li data-testid="learning-path-course-option" class="ui:border-border flex min-w-0 items-center justify-between gap-2 rounded-lg border p-2.5">
                        <span class="min-w-0 flex-1 text-sm font-medium [overflow-wrap:anywhere]">{course.title}</span>
                        <Button
                          type="button"
                          size="sm"
                          variant={selected ? 'secondary' : 'outline'}
                          class="min-h-11 shrink-0"
                          aria-label={$t(selected ? 'learning_paths.builder.added_course' : 'learning_paths.builder.add_course', { title: course.title })}
                          aria-disabled={selected}
                          disabled={!selected && chosenCourses.length >= 50}
                          onclick={() => addCourse(course)}
                        >
                          {#if selected}<CheckIcon />{$t('learning_paths.builder.added')}{:else}<PlusIcon />{$t('learning_paths.admin.add')}{/if}
                        </Button>
                      </li>
                    {/each}
                  </ul>
                  {#if visibleCourseCount < courseOptions.length}
                    <Button type="button" variant="outline" class="min-h-11 w-full" onclick={() => (visibleCourseCount += 5)}>
                      {$t('learning_paths.builder.show_more', { count: courseOptions.length - visibleCourseCount })}
                    </Button>
                  {/if}
                {/if}
                {#if chosenCourses.length}
                  <div class="selection-jump">
                    <Button
                      href="#path-curriculum"
                      variant="link"
                      class="min-h-11 w-full whitespace-normal text-center"
                      testId="learning-path-view-selection"
                    >
                      {$t('learning_paths.builder.view_selection', { count: chosenCourses.length })}<ArrowDownIcon />
                    </Button>
                  </div>
                {/if}
              </section>

              <section class="ui:bg-muted/20 ui:border-border min-w-0 space-y-3 rounded-lg border p-3 sm:p-4" aria-labelledby="path-curriculum">
                <div class="space-y-1">
                  <h4 id="path-curriculum" tabindex="-1" class="scroll-mt-24 font-semibold">{$t('learning_paths.builder.ordered_courses')}</h4>
                  <p class="ui:text-muted-foreground text-sm">{$t('learning_paths.builder.order_help')}</p>
                </div>
                {#if createMessage === 'stale_courses'}
                  <p
                    id="path-course-error"
                    tabindex="-1"
                    class="ui:bg-warning-soft ui:text-warning-foreground rounded-lg p-3 text-sm"
                    role="alert"
                  >
                    {$t('learning_paths.version.stale_courses')}
                  </p>
                {/if}
                {#if chosenCourses.length}
                  <ol class="grid gap-2" data-testid="learning-path-builder-curriculum">
                    {#each chosenCourses as course, index (course.id)}
                      <li class="ui:bg-card ui:border-border min-w-0 space-y-1 rounded-lg border p-2.5" data-testid="learning-path-builder-course">
                        <div class="flex min-w-0 items-start gap-2.5">
                          <span class="ui:bg-muted ui:text-muted-foreground flex size-7 shrink-0 items-center justify-center rounded-md text-sm font-semibold">{index + 1}</span>
                          <span class="min-w-0 flex-1 pt-1 text-sm font-medium [overflow-wrap:anywhere]">{course.label}</span>
                        </div>
                        <div class="flex min-w-0 flex-wrap items-center justify-between gap-1">
                          <Button
                            id={'path-required-' + course.id}
                            type="button"
                            size="sm"
                            variant={course.required ? 'light-default' : 'outline'}
                            class="min-h-11"
                            aria-pressed={course.required}
                            aria-label={$t('learning_paths.builder.required_course', { title: course.label })}
                            testId="learning-path-course-required"
                            onclick={() => (course.required = !course.required)}
                          >
                            {#if course.required}<CheckIcon />{/if}
                            {$t(course.required ? 'learning_paths.required' : 'learning_paths.optional')}
                          </Button>
                          <div class="flex max-w-full flex-wrap items-center">
                            <Button
                              id={'path-up-' + course.id}
                              type="button"
                              size="icon"
                              variant="secondary"
                              class={courseActionClass}
                              aria-label={$t('learning_paths.builder.move_up', { title: course.label })}
                              title={$t('learning_paths.admin.up')}
                              testId="learning-path-course-up"
                              disabled={index === 0}
                              onclick={() => moveCourse(index, -1)}
                            ><ArrowUpIcon /></Button>
                            <Button
                              id={'path-down-' + course.id}
                              type="button"
                              size="icon"
                              variant="secondary"
                              class={courseActionClass}
                              aria-label={$t('learning_paths.builder.move_down', { title: course.label })}
                              title={$t('learning_paths.admin.down')}
                              testId="learning-path-course-down"
                              disabled={index === chosenCourses.length - 1}
                              onclick={() => moveCourse(index, 1)}
                            ><ArrowDownIcon /></Button>
                            <DropdownMenu.Root onOpenChangeComplete={(open) => finishCourseMenuAction(course.id, open)}>
                              <DropdownMenu.Trigger id={'path-actions-' + course.id} disabled={saving}>
                                {#snippet child({ props })}
                                  <Button
                                    {...props}
                                    type="button"
                                    size="icon"
                                    variant="secondary"
                                    class={courseActionClass}
                                    aria-label={$t('learning_paths.builder.course_actions', { title: course.label })}
                                    title={$t('learning_paths.builder.more_actions')}
                                    testId="learning-path-course-actions"
                                  ><MoreHorizontalIcon /></Button>
                                {/snippet}
                              </DropdownMenu.Trigger>
                              <DropdownMenu.Content align="end" onCloseAutoFocus={(event) => preventCourseMenuAutoFocus(course.id, event)}>
                                <DropdownMenu.Item
                                  class="min-h-11"
                                  data-testid="learning-path-course-first"
                                  aria-label={$t('learning_paths.builder.move_first', { title: course.label })}
                                  disabled={saving || index === 0}
                                  onSelect={() => pendingCourseMenuActions.set(course.id, 'first')}
                                ><ChevronsUpIcon />{$t('learning_paths.builder.first')}</DropdownMenu.Item>
                                <DropdownMenu.Item
                                  class="min-h-11"
                                  data-testid="learning-path-course-last"
                                  aria-label={$t('learning_paths.builder.move_last', { title: course.label })}
                                  disabled={saving || index === chosenCourses.length - 1}
                                  onSelect={() => pendingCourseMenuActions.set(course.id, 'last')}
                                ><ChevronsDownIcon />{$t('learning_paths.builder.last')}</DropdownMenu.Item>
                                <DropdownMenu.Separator />
                                <DropdownMenu.Item
                                  class="min-h-11"
                                  data-testid="learning-path-course-remove"
                                  aria-label={$t('learning_paths.builder.remove_course', { title: course.label })}
                                  disabled={saving}
                                  onSelect={() => pendingCourseMenuActions.set(course.id, 'remove')}
                                ><Trash2Icon />{$t('learning_paths.admin.remove')}</DropdownMenu.Item>
                              </DropdownMenu.Content>
                            </DropdownMenu.Root>
                          </div>
                        </div>
                      </li>
                    {/each}
                  </ol>
                {:else}
                  <div class="ui:border-border ui:bg-card space-y-1 rounded-lg border border-dashed p-5 text-center">
                    <p class="font-medium">{$t('learning_paths.builder.empty_selection')}</p>
                    <p class="ui:text-muted-foreground text-sm">{$t('learning_paths.builder.empty_selection_help')}</p>
                  </div>
                {/if}
                {#if chosenCourses.length >= 50}
                  <p class="ui:text-muted-foreground text-sm" role="status">{$t('learning_paths.builder.limit')}</p>
                {/if}
              </section>
            </div>
          </div>

          <Field.Set class="ui:border-border min-w-0 border-t pt-5">
            <Field.Legend>{$t('learning_paths.builder.learning_order')}</Field.Legend>
            <RadioGroup.Root
              value={sequential ? 'sequential' : 'free'}
              onValueChange={(value) => (sequential = value === 'sequential')}
              aria-label={$t('learning_paths.builder.learning_order')}
              class="grid min-w-0 gap-3 sm:grid-cols-2"
            >
              {#each ['sequential', 'free'] as option (option)}
                {@const selected = sequential === (option === 'sequential')}
                <Field.Label
                  for={'path-order-' + option}
                  class="w-full min-w-0 cursor-pointer items-start gap-3 rounded-lg border p-3 {selected
                    ? 'ui:border-primary ui:bg-primary/5'
                    : 'ui:border-border'}"
                >
                  <RadioGroup.Item
                    id={'path-order-' + option}
                    value={option}
                    class="mt-1 size-5"
                    aria-label={$t('learning_paths.builder.' + option + '_order')}
                    aria-describedby={'path-order-help-' + option}
                  />
                  <span class="min-w-0 space-y-1">
                    <span class="block font-semibold">{$t('learning_paths.builder.' + option + '_order')}</span>
                    <span id={'path-order-help-' + option} class="ui:text-muted-foreground block text-sm leading-relaxed font-normal">
                      {$t('learning_paths.builder.' + option + '_help')}
                    </span>
                  </span>
                </Field.Label>
              {/each}
            </RadioGroup.Root>
          </Field.Set>

          <div class="ui:border-border min-w-0 rounded-lg border">
            <Button
              type="button"
              variant="ghost"
              class="h-auto min-h-14 w-full min-w-0 justify-between gap-3 whitespace-normal px-3 py-3 text-left"
              aria-expanded={scenarioOpen}
              aria-controls={scenarioOpen ? 'path-qa-configuration' : undefined}
              testId="learning-path-qa-toggle"
              onclick={toggleScenario}
            >
              <span class="min-w-0 space-y-1">
                <span class="block font-semibold">{$t('learning_paths.builder.qa_optional')}</span>
                <span class="ui:text-muted-foreground block text-sm font-normal [overflow-wrap:anywhere]">
                  {selectedScenario?.title ?? $t('learning_paths.qa.no_requirement')}
                </span>
              </span>
              <ChevronDownIcon class={scenarioOpen ? 'rotate-180' : ''} />
            </Button>
            {#if scenarioOpen}
              <div id="path-qa-configuration" class="ui:border-border grid min-w-0 gap-3 border-t p-3 sm:p-4">
                <p class="ui:text-muted-foreground text-sm">{$t('learning_paths.qa.configuration_help')}</p>
                {#if createMessage === 'stale_scenario'}
                  <p
                    id="path-scenario-error"
                    tabindex="-1"
                    class="ui:bg-warning-soft ui:text-warning-foreground rounded-lg p-3 text-sm"
                    role="alert"
                  >
                    {$t('learning_paths.version.stale_scenario')}
                  </p>
                {/if}
                <div class="flex min-w-0 items-end gap-2">
                  <Field.Field class="min-w-0 flex-1">
                    <Field.Label for="path-scenario-search">{$t('learning_paths.qa.search')}</Field.Label>
                    <Input
                      id="path-scenario-search"
                      data-testid="learning-path-scenario-search"
                      type="search"
                      bind:value={scenarioSearch}
                      maxlength={120}
                      class="min-h-11"
                      onkeydown={(event) => {
                        if (event.key === 'Enter' && !event.isComposing) {
                          event.preventDefault();
                          void findScenarios();
                        }
                      }}
                    />
                  </Field.Field>
                  <Button size="sm" variant="outline" type="button" class="min-h-11" onclick={findScenarios}>
                    {$t('learning_paths.admin.search')}
                  </Button>
                </div>
                {#if scenarioLoading}<p role="status" class="ui:text-muted-foreground text-sm">{$t('learning_paths.builder.searching')}</p>{/if}
                {#if scenarioError}<p role="alert" class="text-sm">{$t('learning_paths.admin.load_error')}</p>{/if}
                <label class="grid min-w-0 gap-1.5 text-sm font-medium">
                  {$t('learning_paths.qa.scenario')}
                  <select
                    class="ui:bg-card ui:focus-visible:ring-ring min-h-11 w-full min-w-0 rounded-lg border px-3 py-2 text-base outline-none focus-visible:ring-2 md:text-sm"
                    value={selectedScenario?.id ?? ''}
                    data-testid="learning-path-practice-scenario"
                    disabled={scenarioLoading}
                    onchange={(event) => {
                      selectedScenario = scenarioChoices.find(({ id }) => id === event.currentTarget.value) ?? null;
                    }}
                  >
                    <option value="">{$t('learning_paths.qa.no_requirement')}</option>
                    {#each scenarioChoices as scenario (scenario.id)}
                      <option value={scenario.id}>{scenario.title}</option>
                    {/each}
                  </select>
                </label>
              </div>
            {/if}
          </div>
        </fieldset>
        <footer class="ui:border-border ui:bg-muted/20 grid min-w-0 gap-3 rounded-b-xl border-t p-4 sm:px-6">
          {#if createMessage === 'create_error'}
            <p role="alert" class="ui:bg-danger-soft ui:text-danger-foreground rounded-lg p-3 text-sm">
              {$t('learning_paths.admin.create_error')}
            </p>
          {/if}
          <div class="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div class="min-w-0 space-y-1">
              <p class="text-sm font-medium" role="status" data-testid="learning-path-create-status">{$t(createStatus)}</p>
              <p class="ui:text-muted-foreground text-xs">{$t('learning_paths.builder.save_help')}</p>
            </div>
            <Button type="submit" class="min-h-11 sm:w-auto" testId="learning-path-create" disabled={!canCreate} loading={saving}>
              {$t('learning_paths.admin.create_title')}
            </Button>
          </div>
        </footer>
      </form>
    {/if}
  </section>

  <div id="path-assign" class="min-w-0 scroll-mt-20">
    <SectionCard title={$t('learning_paths.admin.assign_title')} description={$t('learning_paths.assign_help')}>
      <div class="ui:bg-muted/25 mb-4 min-w-0 space-y-3 rounded-lg border p-3">
        <label class="grid min-w-0 gap-1.5 text-sm font-medium"
          >{$t('learning_paths.admin.job_role')}
          <select
            class="ui:bg-card ui:focus-visible:ring-ring min-h-10 w-full min-w-0 rounded-lg border px-3 py-2 text-base outline-none focus-visible:ring-2 md:text-sm"
            bind:value={roleId}
            onchange={resetRolePreview}
            data-testid="learning-path-role"
          >
            <option value="">{$t('learning_paths.admin.choose_role')}</option>
            {#each roles as role (role.id)}<option value={role.id}>{role.name}</option>{/each}
          </select>
        </label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!roleId || loadingRole}
          testId="learning-path-preview-role"
          onclick={() => previewRole(1)}
        >
          {$t('learning_paths.admin.preview_role')}
        </Button>
        {#if roleError}<p role="alert" class="text-sm">{$t('learning_paths.admin.role_error')}</p>{/if}
        {#if rolePreview}
          <p role="status" class="text-sm" data-testid="learning-path-role-result">
            {$t('learning_paths.admin.role_count', { count: rolePreview.total })}
          </p>
          {#if combinedTargetCount > 500}
            <p class="text-sm">{$t('learning_paths.admin.role_too_large')}</p>
          {/if}
          {#if rolePreview.employees.length}
            <ul class="max-h-36 overflow-auto text-sm">
              {#each rolePreview.employees as employee (employee.id)}<li class="border-b py-1 [overflow-wrap:anywhere]">
                  {employee.label}
                </li>{/each}
            </ul>
            <Button
              type="button"
              variant="outline"
              size="sm"
              testId="learning-path-choose-role"
              disabled={loadingRole || addedRoleTargets === 0 || combinedTargetCount > 500}
              onclick={selectRolePreview}
            >
              {$t('learning_paths.admin.choose_role_page', { count: addedRoleTargets })}
            </Button>
          {/if}
          {#if rolePreview.page > 1 || rolePreview.hasMore}
            <div
              class="flex flex-wrap items-center gap-2"
              aria-busy={loadingRole}
              data-testid="learning-path-role-pagination"
            >
              <Button
                type="button"
                size="sm"
                variant="outline"
                class="min-h-10"
                testId="learning-path-role-previous"
                disabled={loadingRole || rolePreview.page <= 1}
                onclick={() => previewRole(rolePreview!.page - 1)}>{$t('learning_paths.admin.role_previous')}</Button
              >
              <span class="text-sm" aria-live="polite" data-testid="learning-path-role-page">
                {$t('learning_paths.admin.role_page', {
                  page: rolePreview.page,
                  pages: Math.max(1, Math.ceil(rolePreview.total / rolePreview.pageSize))
                })}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                class="min-h-10"
                testId="learning-path-role-next"
                disabled={loadingRole || !rolePreview.hasMore}
                onclick={() => previewRole(rolePreview!.page + 1)}>{$t('learning_paths.admin.role_next')}</Button
              >
            </div>
          {/if}
        {/if}
      </div>
      <form onsubmit={findEmployees} class="mb-3 flex min-w-0 items-end gap-2">
        <label class="grid min-w-0 flex-1 gap-1.5 text-sm font-medium"
          >{$t('learning_paths.admin.search_employee')}
          <input
            class="ui:bg-card ui:focus-visible:ring-ring min-h-10 w-full min-w-0 rounded-lg border px-3 py-2 text-base outline-none focus-visible:ring-2 md:text-sm"
            type="search"
            data-testid="learning-path-employee-search"
            bind:value={employeeSearch}
            required
          />
        </label>
        <Button type="submit" size="sm" variant="outline" testId="learning-path-find-employees"
          >{$t('learning_paths.admin.search')}</Button
        >
      </form>
      {#if employeesApi.message}<p role="alert" class="text-sm">{$t(employeesApi.message)}</p>{/if}
      <ul class="mb-3 max-h-48 overflow-auto">
        {#each offeredEmployees as employee (employee.id)}
          <li
            data-testid="learning-path-employee-option"
            class="flex items-center justify-between gap-2 border-b py-1 text-sm"
          >
            <span class="min-w-0 [overflow-wrap:anywhere]">{employee.fullname} ({employee.employeeCode})</span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={chosenEmployees.length >= 500}
              onclick={() =>
                (chosenEmployees = [
                  ...chosenEmployees,
                  { id: employee.id, label: employee.fullname + ' (' + employee.employeeCode + ')' }
                ])}
            >
              {$t('learning_paths.admin.add')}
            </Button>
          </li>
        {/each}
      </ul>
      <form onsubmit={reviewAssignment} class="grid gap-2">
        <label class="grid min-w-0 gap-1.5 text-sm font-medium"
          >{$t('learning_paths.admin.path')}
          <select
            class="ui:bg-card ui:focus-visible:ring-ring min-h-11 w-full min-w-0 scroll-my-24 rounded-lg border px-3 py-2 text-base outline-none focus-visible:ring-2 md:text-sm"
            bind:this={assignmentPathSelect}
            bind:value={pathId}
            onchange={() => void load()}
            required
            data-testid="learning-path-assignment-path"
          >
            <option value="">{$t('learning_paths.admin.choose_path')}</option>
            {#each activePaths as path (path.id)}
              <option value={path.id}>{path.title}</option>
            {/each}
          </select>
        </label>
        {#if selectedPath}
          {#if !loadError}
            {#key selectedPath.id}
              <LearningPathRolloutPreview path={selectedPath} checking={loading} />
            {/key}
          {:else}
            <p role="alert" class="ui:text-danger-foreground text-sm">{$t('learning_paths.rollout.load_error')}</p>
          {/if}
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              class="h-auto min-h-10 max-w-full whitespace-normal text-left"
              disabled={loading || saving}
              onclick={load}
              testId="learning-path-rollout-refresh"
            >
              {$t('learning_paths.rollout.refresh')}
            </Button>
          </div>
        {/if}
        <label class="grid min-w-0 gap-1.5 text-sm font-medium"
          >{$t('enrollment.due')}
          <input
            class="ui:bg-card ui:focus-visible:ring-ring min-h-10 w-full min-w-0 rounded-lg border px-3 py-2 text-base outline-none focus-visible:ring-2 md:text-sm"
            type="datetime-local"
            data-testid="learning-path-assignment-due-date"
            bind:value={dueDate}
          />
        </label>
        {#if chosenEmployees.length}
          <p class="text-sm font-medium" role="status" data-testid="learning-path-selected-total">
            {$t('learning_paths.admin.selected_total', { count: chosenEmployees.length })}
          </p>
          <ul class="max-h-40 space-y-1 overflow-auto">
            {#each chosenEmployees as employee (employee.id)}
              <li class="flex items-center justify-between gap-2 border-b text-sm">
                <span class="min-w-0 [overflow-wrap:anywhere]">{employee.label}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onclick={() => (chosenEmployees = chosenEmployees.filter(({ id }) => id !== employee.id))}
                >
                  {$t('learning_paths.admin.remove')}
                </Button>
              </li>
            {/each}
          </ul>
        {/if}
        <Button type="submit" testId="learning-path-assign" bind:ref={reviewTrigger} disabled={!canReviewAssignment}>
          {$t('learning_paths.assignment_review.open')}
        </Button>
        {#if saveMessage === 'assign_error'}
          <p role="alert" class="ui:bg-danger-soft ui:text-danger-foreground rounded-lg p-3 text-sm">
            {$t('learning_paths.admin.assign_error')}
          </p>
        {/if}
        {#if assignmentResult}
          <p
            role="status"
            data-testid="learning-path-assignment-result"
            class="ui:bg-success-soft ui:text-success-foreground rounded-lg p-3 text-sm"
          >
            {$t('learning_paths.admin.assigned', assignmentResult)}
          </p>
        {/if}
      </form>
    </SectionCard>
  </div>
  <div id="path-rules" class="min-w-0 scroll-mt-20">
    <LearningPathRoleRules
      paths={activePaths}
      {roles}
      pathsLoading={loading}
      pathsError={loadError}
      refreshPaths={load}
    />
  </div>
  <div id="path-progress" class="min-w-0 scroll-mt-20"><LearningPathProgressPanel {paths} /></div>
  <div id="path-evaluation" class="min-w-0 scroll-mt-20">
    <LearningPathEvaluationPanel {paths} />
  </div>
  <div id="path-manage" class="min-w-0 scroll-mt-20">
    <LearningPathLifecycle {paths} onUpdated={load} onUseAsTemplate={useAsTemplate} />
  </div>
</div>

<Dialog.Root open={reviewOpen} onOpenChange={handleReviewOpenChange}>
  <Dialog.Content
    class="max-h-[90dvh] min-w-0 grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden"
    data-testid="learning-path-assignment-review"
    showCloseButton={false}
    escapeKeydownBehavior={saving ? 'ignore' : 'close'}
    interactOutsideBehavior={saving ? 'ignore' : 'close'}
    onOpenAutoFocus={focusReview}
    onCloseAutoFocus={restoreAssignmentFocus}
  >
    <Dialog.Header>
      <Dialog.Title bind:ref={reviewHeading} tabindex={-1}>{$t('learning_paths.assignment_review.title')}</Dialog.Title>
      <Dialog.Description>{$t('learning_paths.assignment_review.description')}</Dialog.Description>
    </Dialog.Header>
    {#if assignmentReview}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex (Scrollable regions need keyboard focus.) -->
      <div
        class="min-h-0 min-w-0 space-y-3 overflow-y-auto text-sm"
        role="region"
        aria-label={$t('learning_paths.assignment_review.details')}
        tabindex="0"
        aria-busy={saving}
      >
        <dl class="ui:bg-muted/25 grid min-w-0 gap-3 rounded-lg border p-3">
          <div class="min-w-0">
            <dt class="ui:text-muted-foreground">{$t('learning_paths.admin.path')}</dt>
            <dd class="font-medium [overflow-wrap:anywhere]" data-testid="learning-path-review-path">
              {assignmentReview.pathTitle}
            </dd>
            {#if assignmentReview.basedOnTitle}
              <dd class="ui:text-muted-foreground [overflow-wrap:anywhere]">
                {$t('learning_paths.version.based_on', { title: assignmentReview.basedOnTitle })}
              </dd>
            {/if}
            {#if activePaths.filter((path) => path.title === assignmentReview?.pathTitle).length > 1}
              <dd class="ui:text-muted-foreground text-xs [overflow-wrap:anywhere]">
                {$t('learning_paths.assignment_review.path_reference', { id: assignmentReview.pathId })}
              </dd>
            {/if}
          </div>
          <div>
            <dt class="ui:text-muted-foreground">{$t('learning_paths.assignment_review.deadline')}</dt>
            <dd class="font-medium" data-testid="learning-path-review-due-date">
              {assignmentReview.deadline
                ? formatReviewDeadline(assignmentReview.deadline)
                : $t('learning_paths.deadline.no_due_date')}
            </dd>
          </div>
        </dl>
        {#if selectedPath && selectedPath.id === assignmentReview.pathId && !loadError}
          <LearningPathRolloutPreview path={selectedPath} checking={loading} />
        {/if}
        <p class="font-medium" data-testid="learning-path-review-count">
          {$t('learning_paths.assignment_review.people', { count: assignmentReview.employees.length })}
        </p>
        <ul class="min-w-0 space-y-1" data-testid="learning-path-review-people">
          {#each assignmentReview.employees as employee (employee.id)}
            <li class="border-b py-1 [overflow-wrap:anywhere]">{employee.label}</li>
          {/each}
        </ul>
      </div>
    {/if}
    <div class="min-w-0 space-y-2">
      {#if !reviewIsCurrent || loadError}
        <p role="alert" class="ui:text-danger-foreground text-sm">{$t('learning_paths.assignment_review.changed')}</p>
      {:else if saveMessage === 'assign_error'}
        <p role="alert" class="ui:text-danger-foreground text-sm">{$t('learning_paths.admin.assign_error')}</p>
      {/if}
      <Dialog.Footer>
        <Button
          type="button"
          size="sm"
          variant="outline"
          class="min-h-10"
          testId="learning-path-review-cancel"
          disabled={saving}
          onclick={() => handleReviewOpenChange(false)}
        >
          {$t('learning_paths.assignment_review.back')}
        </Button>
        <Button
          type="button"
          size="sm"
          class="min-h-10"
          testId="learning-path-assign-confirm"
          loading={saving}
          disabled={!reviewIsCurrent || !canReviewAssignment}
          onclick={assign}
        >
          {$t('learning_paths.assignment_review.confirm')}
        </Button>
      </Dialog.Footer>
    </div>
  </Dialog.Content>
</Dialog.Root>

<style>
  .curriculum-layout {
    container: curriculum / inline-size;
  }

  @container curriculum (min-width: 47rem) {
    .selection-jump {
      display: none;
    }
  }
</style>
