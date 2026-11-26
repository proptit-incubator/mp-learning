<script lang="ts">
  import { page } from '$app/state';
  import { afterNavigate, goto } from '$app/navigation';
  import { Button } from '@cio/ui/base/button';
  import * as Table from '@cio/ui/base/table';
  import * as DropdownMenu from '@cio/ui/base/dropdown-menu';
  import CopyIcon from '@lucide/svelte/icons/copy';
  import TrashIcon from '@lucide/svelte/icons/trash';
  import CheckIcon from '@lucide/svelte/icons/check';
  import AwardIcon from '@lucide/svelte/icons/award';
  import EllipsisVerticalIcon from '@lucide/svelte/icons/ellipsis-vertical';
  import EyeIcon from '@lucide/svelte/icons/eye';
  import ArrowUpIcon from '@lucide/svelte/icons/arrow-up';
  import ArrowDownIcon from '@lucide/svelte/icons/arrow-down';
  import HistoryIcon from '@lucide/svelte/icons/history';

  import { Chip } from '@cio/ui/custom/chip';
  import { UserAvatar } from '@cio/ui/custom/user-avatar';
  import { Badge } from '@cio/ui/base/badge';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Progress } from '@cio/ui/base/progress';
  import * as Tooltip from '@cio/ui/base/tooltip';
  import { ComingSoon, RoleBasedSecurity, TablePagination, UpgradeBanner } from '$features/ui';
  import TruncatedWithTooltip from '$features/course/components/truncated-with-tooltip.svelte';
  import EnrollmentCell from '$features/course/components/people/enrollment-cell.svelte';
  import WithdrawalHistory from '$features/course/components/people/withdrawal-history.svelte';
  import { AssignCoursesModal } from '$features/enrollment';
  import DeleteConfirmation from '$features/course/components/people/delete-confirmation.svelte';
  import { currentOrg, isStudentLimitReached, studentPreviewCourseId } from '$lib/utils/store/org';

  import { profile } from '$lib/utils/store/user';
  import type {
    CourseMembers,
    CourseMember,
    CourseMembersPagination,
    CoursePeopleView,
    ListPeopleQuery
  } from '$features/course/utils/types';
  import { courseApi } from '$features/course/api';
  import { t } from '$lib/utils/functions/translations';
  import { peopleApi } from '$features/course/api';
  import { deleteMemberModal } from '$features/course/components/people/store';
  import { Search } from '@cio/ui/custom/search';
  import { DebouncedSearch } from '$lib/utils/functions/debounced-search.svelte';
  import { snackbar } from '$features/ui/snackbar/store';
  import { onDestroy, tick, untrack } from 'svelte';
  import {
    formatPeopleShortDate,
    getMemberAvatarUrl,
    getMemberProgressPercent,
    getMemberRoleLabel,
    isStudentMember,
    obscureMemberEmail
  } from '$features/course/utils/people-utils';
  import {
    applyPeopleView,
    clearPeopleFilters,
    countActivePeopleFilters,
    getPeopleQueryFromSearchParams,
    getPeopleSearchParams,
    matchPeopleView
  } from '$features/course/utils/people-query-utils';
  import PeopleFilterPopover from '$features/course/components/people/people-filter-popover.svelte';

  let member: { id?: string; email?: string; profile?: { email: string } } = $state({});
  const isAssignOpen = $derived(page.url.searchParams.get('add') === 'true');

  function setAssignOpen(open: boolean) {
    if (open || !isAssignOpen) return;

    void goto(page.url.pathname, { keepFocus: true, noScroll: true });
  }
  let copiedEmail = $state<string | null>(null);
  let memberRows = $state<CourseMembers>([]);
  let pagination = $state<CourseMembersPagination | null>(null);
  let isLoadingMembers = $state(false);
  let membersRequestId = 0;
  let loadedQueryKey: string | null = null;
  let loadedRosterScope: string | null = null;
  let withdrawalAccessScope = $state<string | null>(null);
  let openedHistoryScope = $state<string | null>(null);
  let historyTrigger = $state<HTMLElement | null>(null);

  const rosterScope = $derived(
    courseApi.course?.id === page.params.id && $currentOrg.id && $profile.id && $currentOrg.roleId
      ? JSON.stringify([courseApi.course.id, $currentOrg.id, $profile.id, $currentOrg.roleId])
      : null
  );
  const canViewWithdrawalHistory = $derived(
    !!rosterScope &&
      withdrawalAccessScope === rosterScope &&
      !!courseApi.course?.title?.trim() &&
      !$studentPreviewCourseId
  );
  const historyOpen = $derived(canViewWithdrawalHistory && openedHistoryScope === rosterScope);

  async function closeHistory() {
    openedHistoryScope = null;
    await tick();
    historyTrigger?.focus();
  }

  const query = $derived(getPeopleQueryFromSearchParams(page.url.searchParams));
  const activeView = $derived(matchPeopleView(query));
  const activeFilterCount = $derived(countActivePeopleFilters(query));

  const search = new DebouncedSearch({
    initial: untrack(() => query.search ?? ''),
    onApply: (nextSearch) => void navigatePeople({ ...query, page: 1, search: nextSearch || undefined })
  });

  async function navigatePeople(nextQuery: ListPeopleQuery) {
    const searchParams = getPeopleSearchParams(nextQuery, page.url.searchParams);
    const nextSearch = searchParams.toString();
    if (nextSearch === page.url.searchParams.toString()) return;

    await goto(`${page.url.pathname}?${nextSearch}`, { keepFocus: true, noScroll: true });
  }

  async function loadMembers(courseId: string, organizationId: string, activeQuery: ListPeopleQuery, scope: string) {
    const requestId = ++membersRequestId;
    isLoadingMembers = true;

    try {
      const response = await peopleApi.list(courseId, activeQuery, organizationId);
      if (requestId !== membersRequestId || rosterScope !== scope) return;

      withdrawalAccessScope = response?.canViewWithdrawalHistory ? scope : null;

      if (response?.data) {
        memberRows = response.data;
        pagination = response.pagination;
      }
    } catch (error) {
      console.error('Failed to load course members:', error);
      if (requestId === membersRequestId) {
        withdrawalAccessScope = null;
        snackbar.error('snackbar.something');
      }
    } finally {
      if (requestId === membersRequestId) {
        isLoadingMembers = false;
      }
    }
  }

  $effect(() => {
    const courseId = courseApi.course?.id;
    const organizationId = $currentOrg.id;
    const scope = rosterScope;
    const activeQuery = query;
    if (scope !== loadedRosterScope) {
      loadedRosterScope = scope;
      loadedQueryKey = null;
      membersRequestId++;
      withdrawalAccessScope = null;
      openedHistoryScope = null;
    }
    if (!courseId || !scope) return;

    const queryKey = `${courseId}:${JSON.stringify(activeQuery)}`;
    if (queryKey === loadedQueryKey) return;

    loadedQueryKey = queryKey;
    isLoadingMembers = true;
    untrack(() => void loadMembers(courseId, organizationId, activeQuery, scope));
  });

  $effect(() => {
    if (!canViewWithdrawalHistory) openedHistoryScope = null;
  });

  onDestroy(() => {
    membersRequestId++;
    search.destroy();
  });

  afterNavigate(() => {
    search.sync(query.search ?? '');
  });

  function refreshCurrentPage() {
    const courseId = courseApi.course?.id;
    if (!courseId || !rosterScope) return;

    void loadMembers(courseId, $currentOrg.id, query, rosterScope);
  }

  function handleFilterChange(patch: Partial<ListPeopleQuery>) {
    void navigatePeople({ ...query, ...patch, page: 1, search: search.takePending() || undefined });
  }

  function handleSortChange(sortBy: ListPeopleQuery['sortBy'], sortOrder: ListPeopleQuery['sortOrder']) {
    void navigatePeople({ ...query, sortBy, sortOrder, page: 1, search: search.takePending() || undefined });
  }

  function handlePageChange(nextPage: number) {
    void navigatePeople({ ...query, page: nextPage, search: search.takePending() || undefined });
  }

  function handleSelectView(view: CoursePeopleView) {
    void navigatePeople({ ...applyPeopleView(view, query), search: search.takePending() || undefined });
  }

  function handleClearFilters() {
    void navigatePeople(clearPeopleFilters(query));
  }

  const tableColumns: { label: string; sortKey?: ListPeopleQuery['sortBy']; wide?: boolean }[] = $derived([
    { label: $t('course.navItem.people.name'), sortKey: 'name' },
    { label: $t('enrollment.how_joined') },
    { label: $t('course.navItem.people.progress'), sortKey: 'progress' },
    { label: $t('course.navItem.people.stage'), wide: true },
    { label: $t('course.navItem.people.enrolled_at'), sortKey: 'enrolledAt' }
  ]);

  function handleSortByHeader(sortBy: ListPeopleQuery['sortBy']) {
    const sortOrder = query.sortBy === sortBy && query.sortOrder === 'asc' ? 'desc' : 'asc';
    handleSortChange(sortBy, sortOrder);
  }

  async function deletePerson() {
    const courseId = courseApi.course?.id;
    if (!member.id || !courseId) return;

    await peopleApi.delete(courseId, member.id);

    if (peopleApi.success) {
      memberRows = memberRows.filter((person) => person.id !== member.id);
      courseApi.group.people = courseApi.group.people.filter((person: { id: string }) => person.id !== member.id);
      courseApi.group.tutors = courseApi.group.tutors.filter((person: CourseMember) => person.id !== member.id);

      const nextPage = memberRows.length === 0 && query.page > 1 ? query.page - 1 : query.page;
      await navigatePeople({ ...query, page: nextPage, search: search.takePending() || undefined });
    }
  }

  function getEmail(person: CourseMember) {
    const { profile, email } = person;

    return profile ? profile.email : email;
  }

  function gotoPerson(person: CourseMember) {
    if (!person.profileId) return;

    goto(`${page.url.href}/${person.profileId}`);
  }

  function shouldIgnoreRowNavigation(event: Event) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;

    return Boolean(
      target.closest('button, a, [data-slot="dropdown-menu-trigger"], [data-slot="dropdown-menu-content"]')
    );
  }

  function handleRowClick(person: CourseMember, event: MouseEvent) {
    if (!person.profileId || shouldIgnoreRowNavigation(event)) return;

    gotoPerson(person);
  }

  function handleRowKeydown(person: CourseMember, event: KeyboardEvent) {
    if (!person.profileId || shouldIgnoreRowNavigation(event)) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;

    event.preventDefault();
    gotoPerson(person);
  }

  const navigableRowClass =
    'group cursor-pointer ui:hover:[&>td]:!ui:bg-secondary/80 focus-visible:[&>td]:ui:bg-secondary/80';
  const stickyActionsHeadClass =
    'ui:bg-muted/95 sticky right-0 z-20 w-12 border-l ui:border-border shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.08)]';
  const stickyActionsCellClass =
    'ui:bg-card group-hover:ui:bg-secondary/80 sticky right-0 z-10 w-12 border-l ui:border-border text-right shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.08)] transition-colors';

  async function copyToClipboard(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      copiedEmail = text;
      setTimeout(() => {
        copiedEmail = null;
      }, 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  }
</script>

<AssignCoursesModal
  bind:open={() => isAssignOpen, setAssignOpen}
  courseIds={courseApi.course?.id ? [courseApi.course.id] : []}
  courseTitle={courseApi.course?.title}
  onAssigned={refreshCurrentPage}
/>

{#if $isStudentLimitReached}
  <UpgradeBanner className="mb-2">{$t('course.navItem.people.invite_modal.student_limit_reached')}</UpgradeBanner>
{/if}

<DeleteConfirmation email={member.email || (member.profile && member.profile.email)} {deletePerson} />

{#if historyOpen && courseApi.course && rosterScope}
  {#key rosterScope}
    <WithdrawalHistory
      courseId={courseApi.course.id}
      organizationId={$currentOrg.id}
      courseTitle={courseApi.course.title}
      onClose={closeHistory}
    />
  {/key}
{:else}
<section class="space-y-5">
  <div class="flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
    <Search
      placeholder={$t('course.navItem.people.search')}
      value={search.draft}
      onValueChange={(nextValue) => search.input(nextValue)}
    />
    <div class="flex flex-wrap items-center gap-2">
      <PeopleFilterPopover
        {query}
        {activeFilterCount}
        isLoading={isLoadingMembers}
        onFilterChange={handleFilterChange}
        onClearFilters={handleClearFilters}
        onSortChange={handleSortChange}
      />
      {#if canViewWithdrawalHistory}
        <Button
          variant="secondary"
          class="min-h-11"
          bind:ref={historyTrigger}
          testId="withdrawal-history-open"
          onclick={() => (openedHistoryScope = rosterScope)}
        >
          <HistoryIcon aria-hidden="true" />
          {$t('enrollment.withdrawal_history.title')}
        </Button>
      {/if}
    </div>
  </div>

  <div class="ui:bg-card ui:border-border overflow-x-auto rounded-xl border shadow-sm" aria-busy={isLoadingMembers}>
    <Tooltip.Provider>
      <Table.Root class="min-w-[920px]">
        <Table.Header>
          <Table.Row>
            {#each tableColumns as column (column.label)}
              <Table.Head
                class={column.wide ? 'max-w-[220px]' : undefined}
                aria-sort={column.sortKey
                  ? query.sortBy === column.sortKey
                    ? query.sortOrder === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
                  : undefined}
              >
                {#if column.sortKey}
                  <button
                    type="button"
                    class="hover:text-foreground focus-visible:ring-ring flex items-center gap-1 rounded focus-visible:ring-2 focus-visible:outline-none"
                    onclick={() => handleSortByHeader(column.sortKey)}
                  >
                    {column.label}
                    {#if query.sortBy === column.sortKey}
                      {#if query.sortOrder === 'asc'}
                        <ArrowUpIcon class="size-3.5" aria-hidden="true" />
                      {:else}
                        <ArrowDownIcon class="size-3.5" aria-hidden="true" />
                      {/if}
                    {/if}
                  </button>
                {:else}
                  {column.label}
                {/if}
              </Table.Head>
            {/each}
            <Table.Head class={stickyActionsHeadClass}></Table.Head>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {#if isLoadingMembers && memberRows.length === 0}
            {#each [0, 1, 2, 3, 4] as row (row)}
              <Table.Row>
                {#each [0, 1, 2, 3, 4, 5] as column (column)}
                  <Table.Cell class="py-5"><Skeleton class="h-5 w-full" /></Table.Cell>
                {/each}
              </Table.Row>
            {/each}
          {:else if memberRows.length === 0}
            <Table.Row>
              <Table.Cell colspan={6} class="ui:text-muted-foreground py-8 text-center text-sm">
                {$t('course.search.empty')}
              </Table.Cell>
            </Table.Row>
          {:else}
            {#each memberRows as person (person.id)}
              <Table.Row
                class={person.profileId ? navigableRowClass : 'group'}
                tabindex={person.profileId ? 0 : undefined}
                onclick={(event) => handleRowClick(person, event)}
                onkeydown={(event) => handleRowKeydown(person, event)}
              >
                <Table.Cell class="min-w-[220px] py-4">
                  {@const roleLabel = getMemberRoleLabel(person)}
                  {#if person.profile}
                    <div class="flex items-start lg:items-center">
                      <UserAvatar
                        src={getMemberAvatarUrl(person)}
                        alt={person.profile.fullname || $t('course.navItem.news_feed.user')}
                        class="mr-3 size-8"
                      />
                      <div class="flex flex-col items-start lg:flex-row lg:items-center">
                        <div class="mr-2">
                          <p class="ui:dark:text-white flex items-center gap-1.5 text-sm font-semibold">
                            <span class="truncate">{person.profile.fullname}</span>
                            {#if roleLabel}
                              <Badge variant="secondary" class="shrink-0 px-1.5 py-0 text-[10px] leading-4 font-medium">
                                {$t(roleLabel)}
                              </Badge>
                            {/if}
                          </p>
                          <p class="ui:text-muted-foreground line-clamp-1 text-xs">
                            {obscureMemberEmail(getEmail(person))}
                          </p>
                        </div>
                        <div class="flex items-center">
                          <RoleBasedSecurity allowedRoles={[1, 2]}>
                            <Button
                              variant="secondary"
                              size="icon"
                              class="h-8 w-8 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
                              onclick={(event) => {
                                event.stopPropagation();
                                void copyToClipboard(getEmail(person) ?? '');
                              }}
                            >
                              {#if copiedEmail === getEmail(person)}
                                <CheckIcon size={16} class="text-green-600" />
                              {:else}
                                <CopyIcon size={16} />
                              {/if}
                            </Button>
                          </RoleBasedSecurity>
                          {#if person.profileId == $profile.id}
                            <ComingSoon label={$t('course.navItem.people.you')} />
                          {/if}
                        </div>
                      </div>
                    </div>
                  {:else}
                    <div class="flex w-2/4 items-start lg:items-center">
                      <UserAvatar alt={person.email || $t('course.navItem.news_feed.user')} class="mr-3 size-8" />
                      <a href="mailto:{person.email}" class="text-md ui:text-primary mr-2 dark:text-white">
                        {person.email}
                      </a>
                      {#if roleLabel}
                        <Badge variant="secondary" class="mr-2 shrink-0 px-1.5 py-0 text-[10px] leading-4 font-medium">
                          {$t(roleLabel)}
                        </Badge>
                      {/if}
                      <div class="flex items-center justify-between">
                        <RoleBasedSecurity allowedRoles={[1, 2]}>
                          <Button
                            variant="secondary"
                            size="icon"
                            class="h-8 w-8 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
                            onclick={(event) => {
                              event.stopPropagation();
                              void copyToClipboard(getEmail(person) ?? '');
                            }}
                          >
                            {#if copiedEmail === getEmail(person)}
                              <CheckIcon size={16} class="text-green-600" />
                            {:else}
                              <CopyIcon size={16} />
                            {/if}
                          </Button>
                        </RoleBasedSecurity>

                        <Chip value={$t('course.navItem.people.pending')} className="bg-yellow-200 text-yellow-700" />
                      </div>
                    </div>
                  {/if}
                </Table.Cell>

                <Table.Cell>
                  {#if isStudentMember(person)}
                    <EnrollmentCell
                      courseId={courseApi.course?.id ?? ''}
                      learnerName={person.profile?.fullname ?? person.email ?? ''}
                      enrollments={person.enrollments ?? []}
                      onChanged={refreshCurrentPage}
                    />
                  {/if}
                </Table.Cell>
                <Table.Cell class="min-w-[140px]">
                  {#if isStudentMember(person)}
                    {@const progressPercent = getMemberProgressPercent(person) ?? 0}
                    <div class="flex items-center gap-3">
                      <div class="w-24 flex-shrink-0">
                        <Progress
                          value={progressPercent}
                          class={progressPercent >= 100 ? '[&_[data-slot=progress-indicator]]:ui:bg-emerald-500' : ''}
                        />
                      </div>
                      <span
                        class={`text-sm font-medium ${progressPercent >= 100 ? 'text-emerald-600 dark:text-emerald-400' : 'ui:text-foreground'}`}
                      >
                        {progressPercent}%
                      </span>
                    </div>
                  {:else}
                    <span class="ui:text-muted-foreground text-sm">—</span>
                  {/if}
                </Table.Cell>

                <Table.Cell class="max-w-[220px]">
                  {#if isStudentMember(person) && person.stage}
                    {#if person.stage.kind === 'certificate_earned'}
                      <Badge
                        variant="outline"
                        class="max-w-[200px] border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300"
                      >
                        <div class="flex min-w-0 items-center gap-1">
                          <AwardIcon class="size-3.5 shrink-0" />
                          <TruncatedWithTooltip
                            text={$t('course.navItem.people.certificate_earned')}
                            maxWidth="100%"
                            class="text-emerald-700 dark:text-emerald-300"
                          />
                        </div>
                      </Badge>
                    {:else if person.stage.kind === 'not_started'}
                      <Badge variant="outline" class="ui:bg-muted ui:text-muted-foreground max-w-[200px]">
                        <TruncatedWithTooltip
                          text={$t('course.navItem.people.not_started')}
                          maxWidth="100%"
                          class="ui:text-muted-foreground"
                        />
                      </Badge>
                    {:else}
                      <div class="flex max-w-[220px] items-center gap-2">
                        <span
                          class="ui:bg-primary/10 ui:text-primary flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
                        >
                          {person.stage.position}
                        </span>
                        <div class="min-w-0 flex-1">
                          <TruncatedWithTooltip
                            text={person.stage.title}
                            maxWidth="100%"
                            class="ui:text-foreground text-sm font-medium"
                          />
                        </div>
                      </div>
                    {/if}
                  {:else}
                    <span class="ui:text-muted-foreground text-sm">—</span>
                  {/if}
                </Table.Cell>

                <Table.Cell class="min-w-[110px]">
                  <span class="ui:text-muted-foreground text-sm">
                    {formatPeopleShortDate(person.enrolledAt ?? person.createdAt)}
                  </span>
                </Table.Cell>

                <Table.Cell class={stickyActionsCellClass}>
                  <RoleBasedSecurity allowedRoles={[1, 2]}>
                    {#if person.profileId !== $profile.id}
                      <DropdownMenu.Root>
                        <DropdownMenu.Trigger
                          class="ui:hover:bg-muted flex items-center justify-center rounded-md p-1"
                          onclick={(event) => event.stopPropagation()}
                        >
                          <EllipsisVerticalIcon size={16} />
                        </DropdownMenu.Trigger>
                        <DropdownMenu.Content align="end">
                          {#if person.profileId}
                            <DropdownMenu.Item
                              onclick={(event) => {
                                event.stopPropagation();
                                gotoPerson(person);
                              }}
                            >
                              <EyeIcon class="mr-2 size-4" />
                              {$t('course.navItem.people.view')}
                            </DropdownMenu.Item>
                          {/if}
                          {#if person.roleId !== 3 || !person.profileId}
                            <DropdownMenu.Item
                              class="text-red-600"
                              onclick={(event) => {
                                event.stopPropagation();
                                member = person;
                                $deleteMemberModal.open = true;
                              }}
                            >
                              <TrashIcon class="mr-2 size-4" />
                              {$t('course.navItem.people.delete_profile')}
                            </DropdownMenu.Item>
                          {/if}
                        </DropdownMenu.Content>
                      </DropdownMenu.Root>
                    {/if}
                  </RoleBasedSecurity>
                </Table.Cell>
              </Table.Row>
            {/each}
          {/if}
        </Table.Body>
      </Table.Root>
    </Tooltip.Provider>
  </div>

  {#if pagination && pagination.totalPages > 1}
    <div class="pt-4">
      <TablePagination
        count={pagination.total}
        perPage={pagination.limit}
        page={query.page}
        onPageChange={handlePageChange}
      />
    </div>
  {/if}
</section>
{/if}
