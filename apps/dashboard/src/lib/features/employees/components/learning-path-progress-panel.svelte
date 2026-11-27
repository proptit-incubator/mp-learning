<script lang="ts">
  import { page as route } from '$app/state';
  import { tick } from 'svelte';
  import { Button } from '@cio/ui/base/button';
  import { Badge } from '@cio/ui/base/badge';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import Download from '@lucide/svelte/icons/download';
  import Search from '@lucide/svelte/icons/search';
  import CalendarDays from '@lucide/svelte/icons/calendar-days';
  import LearningPathStatus from '$features/lms/components/learning-path-status.svelte';
  import LearningPathCourseProgress from '$features/lms/components/learning-path-course-progress.svelte';
  import SectionCard from '$features/ui/section-card.svelte';
  import { getIntlLocale } from '$lib/utils/functions/intl-locale';
  import { t } from '$lib/utils/functions/translations';
  import { classroomio, type InferResponseType } from '$lib/utils/services/api';
  import { currentOrg } from '$lib/utils/store/org';
  import { profile } from '$lib/utils/store/user';
  import LearningPathCourseDetails from './learning-path-course-details.svelte';
  import LearningPathDeadlineEditor from './learning-path-deadline-editor.svelte';

  const endpoint = classroomio['learning-paths'][':pathId'].progress;
  type Report = Extract<InferResponseType<typeof endpoint.$get>, { success: true }>['data'];
  let { paths, team = false }: { paths: { id: string; title: string; archivedAt?: string | null }[]; team?: boolean } =
    $props();

  type ReportStatus = 'active' | 'completed' | 'overdue' | 'renewing' | 'dueSoon';
  const metrics = [
    { key: 'assigned', label: 'learning_paths.report.metric_assigned', status: undefined },
    { key: 'active', label: 'learning_paths.report.metric_active', status: 'active' },
    { key: 'completed', label: 'learning_paths.report.metric_completed', status: 'completed' },
    { key: 'overdue', label: 'learning_paths.report.metric_overdue', status: 'overdue' },
    { key: 'dueSoon', label: 'learning_paths.report.metric_dueSoon', status: 'dueSoon' },
    { key: 'renewing', label: 'learning_paths.report.metric_renewing', status: 'renewing' }
  ] as const;
  let pathId = $state('');
  let searchDraft = $state('');
  let search = $state('');
  let status = $state<ReportStatus | undefined>();
  let data = $state<Report | null>(null);
  let loading = $state(false);
  let failed = $state(false);
  let requestId = 0;
  let exporting = $state(false);
  let exportError = $state<'too_many' | 'failed' | null>(null);
  let reportElement = $state<HTMLElement>();
  let detailVersion = $state(0);
  let loadedScope = $state('');
  const reportScope = $derived(JSON.stringify([$currentOrg.id, $profile.id, team, pathId]));
  const detailContext = $derived(JSON.stringify([reportScope, route.url.href, detailVersion]));

  function clearReport() {
    requestId++;
    detailVersion++;
    loadedScope = '';
    searchDraft = '';
    search = '';
    status = undefined;
    data = null;
    failed = false;
    exportError = null;
    loading = false;
  }

  async function loadReport(page = 1) {
    const selected = pathId;
    if (!selected) return;

    const request = ++requestId;
    const scope = reportScope;
    detailVersion++;
    loadedScope = '';
    loading = true;
    failed = false;
    exportError = null;
    try {
      const response = await endpoint.$get({
        param: { pathId: selected },
        query: {
          page: String(page),
          team: team ? '1' : undefined,
          search: search || undefined,
          status
        }
      });
      const result = await response.json();
      if (request !== requestId || scope !== reportScope) return;

      data = result.success ? result.data : null;
      failed = !result.success;
      if (result.success) loadedScope = scope;
    } catch {
      if (request !== requestId) return;

      data = null;
      failed = true;
    } finally {
      if (request === requestId) loading = false;
    }
  }

  function submitFilters(event: SubmitEvent) {
    event.preventDefault();
    search = searchDraft.trim();
    void loadReport(1);
  }

  function selectStatus(value: ReportStatus | undefined) {
    status = value;
    void loadReport(1);
  }

  export async function openAction(selectedPathId: string, selectedStatus: ReportStatus) {
    if (!paths.some((path) => path.id === selectedPathId)) return;
    clearReport();
    pathId = selectedPathId;
    status = selectedStatus;
    void loadReport(1);
    await tick();
    reportElement?.scrollIntoView({ block: 'start' });
    reportElement?.querySelector<HTMLElement>('select')?.focus({ preventScroll: true });
  }

  async function exportCsv() {
    if (exporting || loading || !pathId || !data?.total) return;

    const request = requestId;
    exporting = true;
    exportError = null;
    try {
      const response = await classroomio['learning-paths'][':pathId']['progress-export'].$get({
        param: { pathId },
        query: {
          team: team ? '1' : undefined,
          search: search || undefined,
          status
        }
      });
      if (request !== requestId) return;
      if (!response.ok) {
        exportError = response.status === 413 ? 'too_many' : 'failed';
        return;
      }
      const blob = await response.blob();
      if (request !== requestId) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'learning-path-report.csv';
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      if (request === requestId) exportError = 'failed';
    } finally {
      exporting = false;
    }
  }

  function formatDate(date: string) {
    return new Intl.DateTimeFormat(getIntlLocale(), {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Ho_Chi_Minh'
    }).format(new Date(date));
  }
</script>

<SectionCard
  title={$t(team ? 'learning_paths.report.team_title' : 'learning_paths.admin.progress_title')}
  class="lg:col-span-2"
>
  <div bind:this={reportElement} class="min-w-0" aria-busy={loading} data-testid="learning-path-report">
    <form
      onsubmit={submitFilters}
      class="ui:bg-muted/25 grid min-w-0 items-end gap-3 rounded-lg border p-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
    >
      <label class="grid min-w-0 gap-1.5 text-sm font-medium">
        {$t('learning_paths.admin.path')}
        <select
          class="ui:bg-card ui:focus-visible:ring-ring min-h-10 w-full min-w-0 rounded-md border px-2 text-sm"
          bind:value={pathId}
          onchange={clearReport}
          data-testid="learning-path-report-select"
        >
          <option value="">{$t('learning_paths.admin.choose_path')}</option>
          {#each paths as path (path.id)}<option value={path.id}
              >{path.title}{path.archivedAt ? ' · ' + $t('learning_paths.lifecycle.archived') : ''}</option
            >{/each}
        </select>
      </label>
      <label class="grid min-w-0 gap-1.5 text-sm font-medium">
        {$t('learning_paths.report.search')}
        <input
          type="search"
          class="ui:bg-card ui:focus-visible:ring-ring min-h-10 w-full min-w-0 rounded-md border px-2 text-base md:text-sm"
          bind:value={searchDraft}
          maxlength="100"
          disabled={!pathId}
          placeholder={$t('learning_paths.report.search_hint')}
          data-testid="learning-path-report-search"
        />
      </label>
      <Button class="min-h-10" type="submit" disabled={loading || !pathId} testId="learning-path-load-report">
        <Search aria-hidden="true" />{$t('learning_paths.admin.show_progress')}
      </Button>
    </form>
    {#if data}
      <div
        class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6"
        aria-label={$t('learning_paths.report.status_filters')}
        role="group"
      >
        {#each metrics as metric (metric.key)}
          <button
            type="button"
            aria-pressed={status === metric.status}
            disabled={loading}
            class="ui:focus-visible:ring-ring min-w-0 rounded-lg border p-3 text-left focus-visible:ring-2
              {status === metric.status ? 'ui:border-primary ui:bg-primary/10' : 'ui:bg-card ui:hover:bg-muted'}"
            data-testid={'learning-path-metric-' + metric.key}
            onclick={() => selectStatus(metric.status)}
          >
            <span class="block text-xl font-semibold tabular-nums">{data.summary[metric.key]}</span>
            <span class="ui:text-muted-foreground block text-xs">{$t(metric.label)}</span>
          </button>
        {/each}
      </div>
      <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p class="ui:text-muted-foreground text-xs" role="status" data-testid="learning-path-report-result-count">
          {$t('learning_paths.report.result_count', { count: data.total })}
        </p>
        <Button
          type="button"
          variant="outline"
          class="min-h-10"
          loading={exporting}
          disabled={loading || !data.total}
          testId="learning-path-report-export"
          onclick={exportCsv}
        >
          <Download aria-hidden="true" />{$t('learning_paths.report.export')}
        </Button>
      </div>
      {#if exportError}<p role="alert" class="ui:text-danger-foreground text-sm">
          {$t(
            exportError === 'too_many' ? 'learning_paths.report.export_too_many' : 'learning_paths.report.export_failed'
          )}
        </p>{/if}
    {/if}
    {#if failed}
      <p role="alert" class="ui:bg-danger-soft ui:text-danger-foreground mt-3 rounded-lg p-3 text-sm">
        {$t('learning_paths.admin.progress_error')}
      </p>
    {:else if loading && !data}
      <div class="mt-3 grid gap-3" aria-hidden="true"><Skeleton class="h-16" /><Skeleton class="h-16" /></div>
    {:else if data && data.rows.length}
      <ul class="mt-3 grid gap-3" aria-label={$t('learning_paths.admin.progress_title')}>
        {#each data.rows as row (row.employeeId)}
          {@const rowStatus = row.completed
            ? 'completed'
            : row.requiredExpired
              ? 'renewing'
              : row.overdue
                ? 'overdue'
                : row.dueSoon
                  ? 'dueSoon'
                  : 'active'}
          <li
            class="ui:bg-card min-w-0 rounded-lg border p-3 sm:p-4"
            data-testid="learning-path-report-row"
            data-state={rowStatus}
          >
            <div class="grid min-w-0 items-start gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
              <div class="min-w-0">
                <p class="font-semibold break-words">{row.fullname}</p>
                <p class="ui:text-muted-foreground text-xs break-words">{row.employeeCode}</p>
              </div>
              <LearningPathCourseProgress completed={row.requiredSatisfied} total={row.requiredTotal} />
              <div class="min-w-0 space-y-1.5 sm:justify-self-end">
                <LearningPathStatus state={rowStatus} />
                {#if row.dueDate}
                  <p class="ui:text-muted-foreground inline-flex items-center gap-1.5 text-xs">
                    <CalendarDays class="size-4 shrink-0" aria-hidden="true" />
                    {$t('enrollment.due')}: {formatDate(row.dueDate)}
                  </p>
                {/if}
                {#if row.automatic}<p class="ui:text-muted-foreground text-xs">
                    {$t('learning_paths.role_rules.automatic')}
                  </p>{/if}
                {#if row.canEditDeadline}
                  <div>
                    <LearningPathDeadlineEditor
                      pathId={data.path.id}
                      employeeId={row.employeeId}
                      name={row.fullname}
                      dueDate={row.dueDate}
                      dueRevision={row.dueRevision}
                      onSaved={() => loadReport(1)}
                    />
                  </div>
                {/if}
              </div>
            </div>
            {#if loadedScope === reportScope && !loading}
              {#key detailContext}
                <LearningPathCourseDetails
                  pathId={data.path.id}
                  employeeId={row.employeeId}
                  name={row.fullname}
                  {team}
                />
              {/key}
            {/if}
          </li>
        {/each}
      </ul>
    {:else if data}
      <p class="ui:text-muted-foreground mt-3 rounded-lg border border-dashed p-4 text-sm">
        {$t('learning_paths.admin.no_progress_rows')}
      </p>
    {:else}
      <p class="ui:text-muted-foreground mt-3 text-sm">{$t('learning_paths.report_hint')}</p>
    {/if}
    {#if data && (data.page > 1 || data.hasMore)}
      <div class="mt-3 flex gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={loading || data.page <= 1}
          onclick={() => loadReport((data?.page ?? 1) - 1)}>{$t('learning_paths.admin.report_previous')}</Button
        >
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={loading || !data.hasMore}
          onclick={() => loadReport((data?.page ?? 1) + 1)}>{$t('learning_paths.admin.report_next')}</Button
        >
      </div>
    {/if}
  </div>
</SectionCard>
