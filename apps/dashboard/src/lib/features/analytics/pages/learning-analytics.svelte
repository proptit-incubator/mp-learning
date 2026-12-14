<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { replaceState } from '$app/navigation';
  import { page } from '$app/state';
  import * as Page from '@cio/ui/base/page';
  import * as Select from '@cio/ui/base/select';
  import * as UnderlineTabs from '@cio/ui/custom/underline-tabs';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import Building2Icon from '@lucide/svelte/icons/building-2';
  import XIcon from '@lucide/svelte/icons/x';

  import CoursesTab from '$features/analytics/components/courses-tab.svelte';
  import DepartmentsTab from '$features/analytics/components/departments-tab.svelte';
  import EmployeesTab from '$features/analytics/components/employees-tab.svelte';
  import OverviewTab from '$features/analytics/components/overview-tab.svelte';
  import PathsTab from '$features/analytics/components/paths-tab.svelte';
  import RefreshButton from '$features/analytics/components/refresh-button.svelte';
  import { LearningAnalyticsApi } from '$features/analytics/api/learning-analytics.svelte';
  import { PathAnalyticsApi } from '$features/analytics/api/path-analytics.svelte';
  import { buildLearningExport } from '$features/analytics/utils/learning-analytics-utils';
  import type { LearningAnalyticsTab, LearningState } from '$features/analytics/utils/types';
  import ExportMenu from '$features/ui/export/export-menu.svelte';
  import { getIntlLocale } from '$lib/utils/functions/intl-locale';
  import { t } from '$lib/utils/functions/translations';
  import { currentOrg } from '$lib/utils/store/org';

  interface Props {
    employeesPath: string;
    coursesPath?: string | null;
    pathsPath?: string | null;
  }

  let { employeesPath, coursesPath = null, pathsPath = null }: Props = $props();

  const TABS: LearningAnalyticsTab[] = ['overview', 'courses', 'paths', 'departments', 'employees'];
  const learningApi = new LearningAnalyticsApi();
  const pathApi = new PathAnalyticsApi();
  const requestedTab = page.url.searchParams.get('view') as LearningAnalyticsTab | null;
  let activeTab = $state<LearningAnalyticsTab>(requestedTab && TABS.includes(requestedTab) ? requestedTab : 'overview');
  let rowState = $state<LearningState | 'all'>('all');
  let pathLoadedFor = '';

  const report = $derived(learningApi.report);
  const snapshot = $derived(report?.snapshot);
  const reportTitle = $derived(
    report?.scope === 'reports' ? 'learning_analytics.my_team_title' : 'learning_analytics.title'
  );
  const initialLoading = $derived(!report && learningApi.loading);
  const departmentLabel = $derived.by(() => {
    if (!learningApi.departmentId) return $t('learning_analytics.departments.all');
    if (learningApi.departmentId === 'none') return $t('learning_analytics.departments.none');

    return (
      learningApi.departmentOptions.find((department) => department.departmentId === learningApi.departmentId)
        ?.department ?? $t('learning_analytics.departments.all')
    );
  });
  const tabBadges = $derived<Partial<Record<LearningAnalyticsTab, number>>>({
    courses: snapshot?.overdue ?? 0,
    paths: pathApi.data?.totals.overdue ?? 0
  });
  const exportDocument = $derived.by(() => {
    const headers = {
      course: $t('learning_analytics.course'),
      assigned: $t('learning_analytics.assigned'),
      notStarted: $t('learning_analytics.not_started'),
      inProgress: $t('learning_analytics.in_progress'),
      completed: $t('learning_analytics.completed'),
      overdue: $t('learning_analytics.overdue'),
      progress: $t('learning_analytics.content_progress')
    };
    const title = $t('learning_analytics.title');
    const subtitle = $t('learning_analytics.snapshot_note');
    const courses = snapshot?.courses ?? [];

    return buildLearningExport(courses, title, subtitle, headers);
  });

  $effect(() => {
    const organizationId = $currentOrg.id;
    untrack(() => learningApi.ensureOrganization(organizationId));
  });

  $effect(() => {
    const organizationId = $currentOrg.id;
    const departmentId = learningApi.departmentId;
    const key = `${organizationId}:${departmentId}`;
    if (!organizationId || key === pathLoadedFor) return;

    pathLoadedFor = key;
    untrack(() => pathApi.load(departmentId));
  });

  onDestroy(() => {
    learningApi.cancel();
    pathApi.cancel();
  });

  function selectTab(tab: LearningAnalyticsTab) {
    activeTab = tab;
    const url = new URL(page.url);
    url.searchParams.set('view', tab);
    replaceState(url, page.state);
  }

  function navigate(tab: LearningAnalyticsTab, state?: LearningState) {
    if (state) rowState = state;
    selectTab(tab);
  }

  function refresh() {
    void learningApi.load();
    void pathApi.load(learningApi.departmentId);
  }

  function formatUpdated(value: string) {
    return new Intl.DateTimeFormat(getIntlLocale(), {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Ho_Chi_Minh'
    }).format(new Date(value));
  }
</script>

<svelte:head><title>{$t(reportTitle)} · MP Learning</title></svelte:head>

<Page.Root class="w-full pb-8">
  <Page.Header>
    <Page.HeaderContent>
      <Page.Eyebrow>{$t('learning_analytics.eyebrow')}</Page.Eyebrow>
      <Page.Title>{$t(reportTitle)}</Page.Title>
      <Page.Subtitle>{$t('learning_analytics.subtitle')}</Page.Subtitle>
      {#if report && report.scope !== 'organization'}
        <p class="ui:text-muted-foreground text-xs" data-testid="learning-report-scope">
          {$t(`learning_analytics.scope.${report.scope}`)}
        </p>
      {/if}
    </Page.HeaderContent>
    <Page.Action>
      <ExportMenu
        document={exportDocument}
        estimatedRowCount={snapshot?.courses.length ?? 0}
        disabled={!report || learningApi.loading || !snapshot?.courses.length}
        testId="learning-report-export"
      />
      <RefreshButton loading={learningApi.loading || pathApi.loading} onClick={refresh} />
    </Page.Action>
  </Page.Header>
  <Page.Body>
    {#snippet child()}
      <div
        class="ui:bg-card ui:shadow-card flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3"
      >
        <div class="flex flex-wrap items-center gap-3">
          <span class="ui:text-muted-foreground inline-flex items-center gap-1.5 text-xs font-medium"
            ><Building2Icon class="custom size-3.5" />{$t('employees.department')}</span
          >
          <Select.Root
            type="single"
            value={learningApi.departmentId}
            onValueChange={(value) => learningApi.selectDepartment(value ?? '')}
          >
            <Select.Trigger class="w-60" data-testid="learning-report-department">{departmentLabel}</Select.Trigger>
            <Select.Content>
              <Select.Item value="">{$t('learning_analytics.departments.all')}</Select.Item>
              {#each learningApi.departmentOptions as department (department.departmentId ?? 'none')}
                <Select.Item value={department.departmentId ?? 'none'}
                  >{department.department || $t('learning_analytics.departments.none')}</Select.Item
                >
              {/each}
            </Select.Content>
          </Select.Root>
          {#if learningApi.departmentId}
            <span
              class="ui:bg-accent ui:text-accent-foreground inline-flex items-center gap-2 rounded-full py-1 pr-1 pl-3 text-xs font-medium"
              data-testid="learning-report-department-chip"
            >
              {$t('learning_analytics.departments.viewing', { name: departmentLabel })}
              <button
                type="button"
                class="ui:hover:bg-background/70 rounded-full p-1"
                aria-label={$t('learning_analytics.departments.clear')}
                onclick={() => learningApi.selectDepartment('')}><XIcon class="custom size-3.5" /></button
              >
            </span>
          {/if}
        </div>
        <p class="ui:text-muted-foreground text-[11px]">
          {$t('learning_analytics.snapshot_note')}
          {#if report}· {$t('learning_analytics.updated', { time: formatUpdated(report.generatedAt) })}{/if}
        </p>
      </div>

      {#if learningApi.failed}
        <div
          role="alert"
          class="ui:bg-danger-soft ui:text-danger-foreground flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm"
        >
          <p>{$t('learning_analytics.load_error')}</p>
          <Button variant="outline" size="sm" onclick={() => learningApi.load()}>{$t('mp_workspace.retry')}</Button>
        </div>
      {/if}

      <UnderlineTabs.Root
        bind:value={activeTab}
        onValueChange={(value) => selectTab(value as LearningAnalyticsTab)}
        class="min-w-0"
      >
        <UnderlineTabs.List>
          {#each TABS as tab (tab)}
            <UnderlineTabs.Trigger value={tab} data-testid={`learning-report-tab-${tab}`}>
              {$t(`learning_analytics.views.tabs.${tab}`)}
              {#if tabBadges[tab]}
                <span
                  class="ui:bg-danger-soft ui:text-danger-foreground ml-1.5 rounded-full px-1.5 text-[10px] font-semibold tabular-nums"
                  >{tabBadges[tab]}</span
                >
              {/if}
            </UnderlineTabs.Trigger>
          {/each}
        </UnderlineTabs.List>

        {#if initialLoading || !report}
          <div class="mt-4 space-y-4">
            <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {#each [0, 1, 2, 3] as index (index)}<Skeleton class="h-28 w-full rounded-xl" />{/each}
            </div>
            <Skeleton class="h-64 w-full rounded-xl" />
          </div>
        {:else}
          <UnderlineTabs.Content value="overview" class="mt-4">
            <OverviewTab
              {report}
              pathData={pathApi.data}
              pathLoading={pathApi.loading}
              range={learningApi.range}
              activityLoading={learningApi.loading}
              {employeesPath}
              {pathsPath}
              onrange={(days) => learningApi.load(days)}
              onnavigate={navigate}
            />
          </UnderlineTabs.Content>
          <UnderlineTabs.Content value="courses" class="mt-4">
            <CoursesTab {report} {coursesPath} />
          </UnderlineTabs.Content>
          <UnderlineTabs.Content value="paths" class="mt-4">
            <PathsTab
              data={pathApi.data}
              loading={pathApi.loading}
              failed={pathApi.failed}
              {pathsPath}
              onretry={() => pathApi.load(learningApi.departmentId)}
            />
          </UnderlineTabs.Content>
          <UnderlineTabs.Content value="departments" class="mt-4">
            <DepartmentsTab
              {report}
              pathData={pathApi.data}
              selectedDepartmentId={learningApi.departmentId}
              onselect={(departmentId) => learningApi.selectDepartment(departmentId)}
            />
          </UnderlineTabs.Content>
          <UnderlineTabs.Content value="employees" class="mt-4">
            <EmployeesTab
              {report}
              pathData={pathApi.data}
              departmentId={learningApi.departmentId}
              bind:rowState
              {employeesPath}
              {coursesPath}
              {pathsPath}
            />
          </UnderlineTabs.Content>
        {/if}
      </UnderlineTabs.Root>
    {/snippet}
  </Page.Body>
</Page.Root>
