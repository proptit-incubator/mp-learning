<script lang="ts">
  import { resolve } from '$app/paths';
  import { untrack } from 'svelte';
  import AwardIcon from '@lucide/svelte/icons/award';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import { Search } from '@cio/ui/custom/search';
  import { CoursesApi } from '$features/course/api/courses.svelte';
  import { profile } from '$lib/utils/store/user';
  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { getIntlLocale } from '$lib/utils/functions/intl-locale';
  import type { UserEnrolledCourses } from '$features/course/types';
  import { isStudentCourseAssigned } from '$features/course/utils/student-course-progress';
  import { normalizeLearningSearch } from '../utils/learning-overview';

  const filters = ['all', 'valid', 'expiring', 'expired', 'revoked', 'legacy'] as const;
  const statusVariants = {
    valid: 'success',
    expiring: 'warning',
    expired: 'destructive',
    revoked: 'destructive',
    legacy: 'secondary'
  } as const;
  const expiringWindowMs = 30 * 24 * 60 * 60 * 1000;

  let walletApi = $state.raw<CoursesApi | null>(null);
  let loadedScope = $state('');
  let searchValue = $state('');
  let statusFilter = $state<(typeof filters)[number]>('all');
  const scope = $derived($profile.id && $currentOrg.id ? `${$profile.id}:${$currentOrg.id}` : '');

  function certificateStatus(course: UserEnrolledCourses[number], now: number): Exclude<(typeof filters)[number], 'all'> {
    if (course.certificateRevoked || course.certificateIssue?.status === 'revoked') return 'revoked';
    if (!course.certificateIssue) return 'legacy';
    if (!course.certificateIssue.expiresAt) return 'valid';

    const remaining = new Date(course.certificateIssue.expiresAt).getTime() - now;
    if (remaining <= 0) return 'expired';
    if (remaining <= expiringWindowMs) return 'expiring';

    return 'valid';
  }

  function formatDate(value: string) {
    return new Intl.DateTimeFormat(getIntlLocale(), { dateStyle: 'medium' }).format(new Date(value));
  }

  function hasRenewalTraining(course: UserEnrolledCourses[number]) {
    return (course.recertificationMonths ?? 0) > 0;
  }

  function certificatePriority(course: UserEnrolledCourses[number], status: (typeof filters)[number]) {
    if (status === 'expired' && hasRenewalTraining(course)) return 0;
    if (status === 'expiring') return 1;

    return 2;
  }

  const earnedCertificates = $derived.by(() => {
    const now = Date.now();
    const courses = loadedScope === scope ? (walletApi?.enrolledCourses ?? []) : [];

    return courses
      .filter((course) => course.certificateIssue || course.certificateEarnedAt || course.certificateRevoked)
      .map((course) => ({
        course,
        issuedAt: course.certificateIssue?.issuedAt ?? course.certificateEarnedAt,
        status: certificateStatus(course, now)
      }))
      .sort((left, right) => {
        const priority = certificatePriority(left.course, left.status) - certificatePriority(right.course, right.status);
        if (priority !== 0) return priority;

        if (left.status === 'expiring' && right.status === 'expiring') {
          const expiryOrder =
            Date.parse(left.course.certificateIssue!.expiresAt!) - Date.parse(right.course.certificateIssue!.expiresAt!);
          if (expiryOrder !== 0) return expiryOrder;
        }

        return (Date.parse(right.issuedAt ?? '') || 0) - (Date.parse(left.issuedAt ?? '') || 0);
      });
  });

  const filteredCertificates = $derived.by(() => {
    const query = normalizeLearningSearch(searchValue);

    return earnedCertificates.filter(({ course, status }) => {
      if (statusFilter !== 'all' && status !== statusFilter) return false;

      const title = normalizeLearningSearch(course.title ?? '');
      const description = normalizeLearningSearch(course.description ?? '');
      return title.includes(query) || description.includes(query);
    });
  });

  const isFiltered = $derived(Boolean(searchValue.trim()) || statusFilter !== 'all');
  const isLoading = $derived(!scope || loadedScope !== scope || walletApi?.isLoading);
  const hasLoaded = $derived(!isLoading && !walletApi?.error);
  const statusCounts = $derived.by(() => {
    const counts = { all: earnedCertificates.length, valid: 0, expiring: 0, expired: 0, revoked: 0, legacy: 0 };
    for (const { status } of earnedCertificates) counts[status]++;
    return counts;
  });

  function resetFilters() {
    searchValue = '';
    statusFilter = 'all';
  }

  function loadCertificates(currentScope: string) {
    const requestApi = new CoursesApi();
    walletApi = requestApi;
    loadedScope = '';
    void requestApi.getEnrolledCourses().finally(() => {
      if (walletApi === requestApi) loadedScope = currentScope;
    });
  }

  $effect(() => {
    const currentScope = scope;
    if (!currentScope) return;

    untrack(() => loadCertificates(currentScope));
  });
</script>

<div class="space-y-4">
  <div class="flex flex-wrap items-center gap-2">
    <div class="min-w-0 flex-1 basis-48">
      <Search
        bind:value={searchValue}
        placeholder={$t('certificates.search')}
        class="ui:w-full ui:max-w-none"
        data-testid="certificate-search"
      />
    </div>
    {#if isFiltered}
      <Button variant="outline" size="sm" onclick={resetFilters} testId="certificate-reset-filters">
        {$t('certificates.reset_filters')}
      </Button>
    {/if}
  </div>

  <div class="flex flex-wrap gap-2" role="group" aria-label={$t('certificates.status_filter')}>
    {#each filters as filter (filter)}
      <Button
        type="button"
        size="sm"
        class="ui:h-auto ui:min-h-8 ui:max-w-full ui:whitespace-normal ui:py-1.5"
        variant={statusFilter === filter ? 'default' : 'outline'}
        aria-pressed={statusFilter === filter}
        testId={`certificate-filter-${filter}`}
        onclick={() => (statusFilter = filter)}
      >
        {#if hasLoaded}
          {$t('certificates.status_count', { status: $t(`certificates.status.${filter}`), count: statusCounts[filter] })}
        {:else}
          {$t(`certificates.status.${filter}`)}
        {/if}
      </Button>
    {/each}
  </div>

  {#if hasLoaded}
    <p class="ui:text-muted-foreground text-sm" aria-live="polite" data-testid="certificate-result-count">
      {$t('certificates.result_count', { shown: filteredCertificates.length, total: earnedCertificates.length })}
    </p>
  {/if}

  {#if isLoading}
    <div class="grid gap-3 sm:grid-cols-2" aria-busy="true">
      {#each [0, 1, 2] as index (index)}
        <Skeleton class="h-48 w-full rounded-xl" />
      {/each}
    </div>
  {:else if walletApi?.error}
    <div
      role="alert"
      class="ui:bg-danger-soft ui:text-danger-foreground flex flex-wrap items-center justify-between gap-3 rounded-xl p-4"
    >
      <p class="text-sm">{$t('mp_workspace.load_error')}</p>
      <Button variant="outline" size="sm" onclick={() => loadCertificates(scope)}>{$t('mp_workspace.retry')}</Button>
    </div>
  {:else if filteredCertificates.length === 0}
    <Empty
      title={isFiltered ? $t('certificates.no_results_title') : $t('certificates.empty_title')}
      description={isFiltered ? $t('certificates.no_results_description') : $t('certificates.empty_description')}
    >
      {#if !isFiltered}
        <Button href="/lms/mylearning">{$t('certificates.go_to_my_learning')}</Button>
      {/if}
    </Empty>
  {:else}
    <ul class="grid gap-3 sm:grid-cols-2" aria-label={$t('certificates.heading')}>
      {#each filteredCertificates as { course, issuedAt, status } (course.id)}
        <li
          class="ui:bg-card ui:border-border flex min-w-0 flex-col gap-4 rounded-xl border p-4 shadow-sm sm:p-5"
          data-testid="certificate-wallet-card"
          data-state={status}
        >
          <div class="flex min-w-0 items-start gap-3">
            <span class="ui:bg-muted ui:text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-lg">
              <AwardIcon class="size-5" aria-hidden="true" />
            </span>
            <div class="min-w-0 flex-1 space-y-2">
              <h2 class="break-words font-semibold">{course.title}</h2>
              <Badge variant={statusVariants[status]} class="ui:max-w-full ui:whitespace-normal">
                {$t(`certificates.status.${status}`)}
              </Badge>
            </div>
          </div>
          <dl class="grid gap-2 text-sm">
            {#if issuedAt}
              <div class="flex flex-wrap justify-between gap-x-3">
                <dt class="ui:text-muted-foreground">{$t('certificates.earned_on')}</dt>
                <dd><time datetime={issuedAt}>{formatDate(issuedAt)}</time></dd>
              </div>
            {/if}
            {#if course.certificateIssue?.expiresAt}
              <div class="flex flex-wrap justify-between gap-x-3">
                <dt class="ui:text-muted-foreground">{$t('certificates.expires_on')}</dt>
                <dd><time datetime={course.certificateIssue.expiresAt}>{formatDate(course.certificateIssue.expiresAt)}</time></dd>
              </div>
            {/if}
            {#if course.certificateIssue?.revokedAt}
              <div class="flex flex-wrap justify-between gap-x-3">
                <dt class="ui:text-muted-foreground">{$t('certificates.revoked_on')}</dt>
                <dd><time datetime={course.certificateIssue.revokedAt}>{formatDate(course.certificateIssue.revokedAt)}</time></dd>
              </div>
            {/if}
          </dl>
          {#if status === 'legacy'}
            <p class="ui:text-muted-foreground text-sm">{$t('certificates.legacy_description')}</p>
            <div class="mt-auto">
              <Button
                size="sm"
                variant="outline"
                class="ui:h-auto ui:min-h-8 ui:max-w-full ui:whitespace-normal ui:py-1.5"
                href={resolve('/courses/[id]/certificates', { id: course.id })}
              >
                {$t('certificates.view_legacy_details')}
              </Button>
            </div>
          {:else if status === 'valid' || status === 'expiring'}
            {#if status === 'expiring' && hasRenewalTraining(course) && isStudentCourseAssigned(course)}
              <p class="ui:text-muted-foreground text-sm" data-testid="certificate-expiring-next-step">
                {$t('certificates.expiring_next_step')}
              </p>
            {/if}
            <div class="mt-auto">
              <Button
                size="sm"
                variant="outline"
                class="ui:h-auto ui:min-h-8 ui:max-w-full ui:whitespace-normal ui:py-1.5"
                href={resolve('/courses/[id]/certificates', { id: course.id })}
              >
                {$t('certificates.view_certificate')}
              </Button>
            </div>
          {:else if status === 'expired' && hasRenewalTraining(course)}
            <div class="mt-auto">
              <Button
                size="sm"
                variant="outline"
                class="ui:h-auto ui:min-h-8 ui:max-w-full ui:whitespace-normal ui:py-1.5"
                href={resolve('/courses/[id]/lessons', { id: course.id })}
              >
                {$t('certificates.renewal_options')}
              </Button>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>
