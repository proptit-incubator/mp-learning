<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
  import { navigating, page } from '$app/state';
  import { classroomio } from '$lib/utils/services/api';
  import { profile } from '$lib/utils/store/user';
  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import * as InputGroup from '@cio/ui/base/input-group';
  import * as Select from '@cio/ui/base/select';
  import { Label } from '@cio/ui/base/label';
  import { uiLabels } from '@cio/ui/tools';
  import { Empty } from '@cio/ui/custom/empty';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import LibraryCourseCard from '../components/library-course-card.svelte';
  import { COURSE_SORT_OPTIONS, parseCourseSortValue } from '$features/course/utils/constants';
  import { DebouncedSearch } from '$lib/utils/functions/debounced-search.svelte';
  import { LibraryApi } from '../api/library.svelte';
  import * as Pagination from '@cio/ui/base/pagination';
  import { Button } from '@cio/ui/base/button';
  import Bookmark from '@lucide/svelte/icons/bookmark';
  import SearchIcon from '@lucide/svelte/icons/search';
  import XIcon from '@lucide/svelte/icons/x';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import {
    CATALOG_PAGE_SIZE,
    CATALOG_SEARCH_MAX_LENGTH,
    catalogSearchSuffix,
    changeCatalogQuery,
    clearCatalogFilters,
    hasCatalogFilters,
    lastCatalogPage,
    mergeCatalogSearchParams,
    parseCatalogQuery,
    type CatalogQuery
  } from '../utils/catalog-query';

  const libraryApi = new LibraryApi();
  const catalog = $derived(parseCatalogQuery(page.url.searchParams));
  const catalogSearch = $derived(catalogSearchSuffix(page.url.searchParams));
  let pendingUrl = $state.raw<URL | null>(null);
  const catalogNavigations = new Set<URL>();
  let searchInput = $state<HTMLInputElement | null>(null);
  let refresh = $state(0);
  const savedOnly = $derived(catalog.saved);
  const viewScope = $derived(`${$currentOrg.id}:${$profile.id}:${savedOnly}`);
  let skills = $state<{ id: string; name: string }[]>([]);
  const validSkill = $derived(catalog.skill);
  let skillLoadFailed = $state(false);

  $effect(() => {
    if (!$currentOrg.id || !$profile.id) return;

    const controller = new AbortController();
    skills = [];
    skillLoadFailed = false;
    void loadSkills(controller.signal);
    return () => controller.abort();
  });

  async function loadSkills(signal: AbortSignal) {
    try {
      const response = await classroomio.skills.$get({ query: {} }, { init: { signal } });
      const result = await response.json();
      if (signal.aborted) return;

      if (result.success) skills = result.data.map(({ id, name }) => ({ id, name }));
      else skillLoadFailed = true;
    } catch {
      if (!signal.aborted) skillLoadFailed = true;
    }
  }

  const search = new DebouncedSearch({
    initial: untrack(() => catalog.search),
    onApply: (value) => changeFilters({ search: value })
  });
  const activeFilters = $derived(hasCatalogFilters(catalog));
  const pagination = $derived(libraryApi.pagination);
  const sortOptions = $derived(COURSE_SORT_OPTIONS.map((option) => ({ value: option.value, label: $t(option.label) })));
  const requestKey = $derived(JSON.stringify([viewScope, catalog, refresh]));
  let requestedKey = '';
  let completedKey = $state('');
  let requestVersion = 0;
  let attemptedCorrectionKey = '';

  function syncSearch(value: string) {
    search.reset();
    search.sync(value);
  }

  async function navigateCatalog(query: CatalogQuery) {
    const base = pendingUrl ?? page.url;
    const url = new URL(base);
    const params = mergeCatalogSearchParams(base.searchParams, query);
    if (params.toString() === base.searchParams.toString()) return;

    url.search = params.toString();
    pendingUrl = url;
    catalogNavigations.add(url);
    try {
      await goto(url, { replaceState: true, noScroll: true, keepFocus: true, state: page.state });
    } catch (error) {
      if (pendingUrl === url) console.error('Could not update catalog URL', error);
    } finally {
      catalogNavigations.delete(url);
      if (pendingUrl === url) {
        pendingUrl = null;
        if (page.url.href !== url.href) syncSearch(parseCatalogQuery(page.url.searchParams).search);
      }
    }
  }

  function changeFilters(patch: Partial<CatalogQuery>) {
    const current = parseCatalogQuery((pendingUrl ?? page.url).searchParams);
    const next = changeCatalogQuery(current, { search: search.takePending(), ...patch });
    void navigateCatalog(next);
  }

  function clearFilters() {
    const current = parseCatalogQuery((pendingUrl ?? page.url).searchParams);
    search.reset();
    searchInput?.focus();
    void navigateCatalog(clearCatalogFilters(current));
  }

  function clearSearch() {
    search.input('');
    searchInput?.focus();
  }

  function onSavedChange() {
    if (savedOnly) refresh++;
  }

  function isCatalogNavigation(url: URL | undefined) {
    return Array.from(catalogNavigations).some((destination) => destination.href === url?.href);
  }

  beforeNavigate((navigation) => {
    if (navigation.type !== 'goto' || !isCatalogNavigation(navigation.to?.url)) search.destroy();
  });

  afterNavigate((navigation) => {
    if (navigation.type === 'goto' && isCatalogNavigation(navigation.to?.url)) return;

    pendingUrl = null;
    const current = parseCatalogQuery(page.url.searchParams);
    syncSearch(current.search);
    void navigateCatalog(current);
  });

  async function loadCatalog(query: CatalogQuery, scope: string, key: string, version: number) {
    await libraryApi.loadLibrary(
      {
        limit: CATALOG_PAGE_SIZE,
        page: query.page,
        search: query.search || undefined,
        sort: query.saved ? undefined : query.sort,
        skill: query.skill || undefined,
        saved: query.saved ? '1' : undefined
      },
      scope
    );
    if (version === requestVersion && !libraryApi.loadFailed) completedKey = key;
  }

  $effect(() => {
    const organizationId = $currentOrg.id;
    const profileId = $profile.id;
    const query = catalog;
    const scope = viewScope;
    const key = requestKey;
    if (key === requestedKey || (pendingUrl && organizationId && profileId)) return;

    requestedKey = key;
    completedKey = '';
    attemptedCorrectionKey = '';
    const version = ++requestVersion;
    if (!profileId || !organizationId) {
      untrack(() => libraryApi.clear());
      return;
    }

    untrack(() => void loadCatalog(query, scope, key, version));
  });

  $effect(() => {
    if (
      pendingUrl ||
      navigating.to ||
      completedKey !== requestKey ||
      !pagination ||
      attemptedCorrectionKey === requestKey
    )
      return;

    const correctedPage = lastCatalogPage(catalog.page, pagination.totalPages);
    if (correctedPage !== catalog.page) {
      attemptedCorrectionKey = requestKey;
      untrack(() => void navigateCatalog({ ...catalog, page: correctedPage }));
    }
  });

  onDestroy(() => {
    requestVersion++;
    search.destroy();
    libraryApi.cancel();
  });
</script>

{#if libraryApi.loadFailed}
  <div role="alert" class="ui:bg-danger-soft ui:text-danger-foreground mb-4 rounded-xl p-4 text-sm">
    {$t('mp_workspace.load_error')}
  </div>
  <Button variant="outline" size="sm" onclick={() => refresh++}>{$t('mp_workspace.retry')}</Button>
{/if}

<div class="mb-4 flex flex-wrap gap-2" role="group" aria-label={$t('training_library.saved_filter')}>
  <Button
    type="button"
    size="sm"
    class="min-h-10"
    variant={savedOnly ? 'outline' : 'default'}
    aria-pressed={!savedOnly}
    testId="library-filter-all"
    onclick={() => changeFilters({ saved: false })}
  >
    {$t('training_library.all_courses')}
  </Button>
  <Button
    type="button"
    size="sm"
    class="min-h-10"
    variant={savedOnly ? 'default' : 'outline'}
    aria-pressed={savedOnly}
    testId="library-filter-saved"
    onclick={() => changeFilters({ saved: true })}
  >
    <Bookmark aria-hidden="true" />{$t('training_library.saved_list')}
  </Button>
</div>

<div class="mb-4 grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap">
  <div class="grid min-w-0 gap-2 lg:flex-1">
    <Label for="explore-search">{$t('learning_discovery.search_label')}</Label>
    <InputGroup.Root class="ui:bg-card min-h-10">
      <InputGroup.Addon><SearchIcon aria-hidden="true" /></InputGroup.Addon>
      <InputGroup.Input
        id="explore-search"
        data-testid="explore-search"
        type="text"
        role="searchbox"
        inputmode="search"
        maxlength={CATALOG_SEARCH_MAX_LENGTH}
        bind:ref={searchInput}
        bind:value={search.draft}
        oncompositionstart={() => search.destroy()}
        oncompositionend={(event) => search.input(event.currentTarget.value)}
        oninput={(event) => {
          if (!(event instanceof InputEvent) || !event.isComposing) search.input(event.currentTarget.value);
        }}
        onkeydown={(event) => {
          if (event.key === 'Enter' && !event.isComposing) search.flush();
        }}
      />
      {#if search.draft}
        <InputGroup.Addon align="inline-end">
          <InputGroup.Button
            variant="secondary"
            size="icon-sm"
            aria-label={uiLabels.clear_search}
            onclick={clearSearch}
          >
            <XIcon aria-hidden="true" />
          </InputGroup.Button>
        </InputGroup.Addon>
      {/if}
    </InputGroup.Root>
  </div>
  <div class="grid min-w-0 gap-2 lg:w-56">
    <Label for="explore-skill-filter">{$t('learning_discovery.filter')}</Label>
    <select
      id="explore-skill-filter"
      class="ui:border-input ui:bg-card ui:focus-visible:border-ring ui:focus-visible:ring-ring/50 min-h-10 w-full min-w-0 rounded-lg border px-3 text-sm focus-visible:ring-[3px] focus-visible:outline-none"
      value={validSkill}
      onchange={(event) => changeFilters({ skill: event.currentTarget.value })}
      data-testid="explore-skill-filter"
    >
      <option value="">{$t('learning_discovery.all_skills')}</option>
      {#if validSkill && !skills.some(({ id }) => id === validSkill)}
        <option value={validSkill}>{$t('learning_discovery.selected_skill')}</option>
      {/if}
      {#each skills as skill (skill.id)}<option value={skill.id}>{skill.name}</option>{/each}
    </select>
  </div>
  {#if !savedOnly}
    <div class="grid min-w-0 gap-2 lg:w-48">
      <Label id="explore-sort-label" for="explore-sort">{$t('learning_discovery.sort_label')}</Label>
      <Select.Root
        type="single"
        value={catalog.sort}
        onValueChange={(value) => changeFilters({ sort: parseCourseSortValue(value) })}
      >
        <Select.Trigger
          id="explore-sort"
          class="min-h-10 w-full max-w-none"
          aria-labelledby="explore-sort-label"
          data-testid="explore-sort"
        >
          {sortOptions.find((option) => option.value === catalog.sort)?.label}
        </Select.Trigger>
        <Select.Content>
          {#each sortOptions as option (option.value)}
            <Select.Item value={option.value} label={option.label}>{option.label}</Select.Item>
          {/each}
        </Select.Content>
      </Select.Root>
    </div>
  {/if}
  {#if activeFilters || search.draft.trim()}
    <Button type="button" variant="outline" class="min-h-10" testId="explore-clear-filters" onclick={clearFilters}>
      {$t('learning_discovery.clear_filters')}
    </Button>
  {/if}
</div>
{#if skillLoadFailed}<p role="status" class="ui:text-muted-foreground mb-3 text-sm">
    {$t('learning_discovery.skill_error')}
  </p>{/if}
{#if validSkill}
  <a
    class="ui:text-primary mb-4 inline-flex text-sm underline"
    data-testid="explore-practice-link"
    href={'/lms/practice?skill=' + validSkill}>{$t('learning_discovery.practice_for_skill')}</a
  >
{/if}
{#if !libraryApi.courses && !libraryApi.loadFailed}
  <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
    {#each [0, 1, 2] as index (index)}<Skeleton class="h-64 rounded-xl" />{/each}
  </div>
{:else if libraryApi.courses?.length === 0 && !libraryApi.loadFailed}
  <Empty
    title={$t(
      activeFilters ? 'mp_workspace.no_results' : savedOnly ? 'training_library.saved_empty' : 'explore.empty_heading'
    )}
    description={$t(
      activeFilters
        ? 'mp_workspace.adjust_search'
        : savedOnly
          ? 'training_library.saved_empty_help'
          : 'explore.empty_description'
    )}
    variant="page"
  />
{:else if libraryApi.courses}
  <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy={libraryApi.isLibraryLoading}>
    {#each libraryApi.courses as course (course.id)}<LibraryCourseCard
        {course}
        {onSavedChange}
        {catalogSearch}
      />{/each}
  </div>
{/if}

{#if pagination && pagination.totalPages > 1 && catalog.page <= pagination.totalPages}
  <Pagination.Root
    count={pagination.total}
    perPage={pagination.limit}
    page={catalog.page}
    siblingCount={0}
    onPageChange={(pageNumber) => changeFilters({ page: pageNumber })}
    class="mt-6"
  >
    {#snippet children({ pages, currentPage: activePage })}
      <Pagination.Content class="flex-wrap justify-center">
        <Pagination.Item
          ><Pagination.PrevButton><ChevronLeft aria-hidden="true" /></Pagination.PrevButton></Pagination.Item
        >
        {#each pages as pageItem (pageItem.key)}
          {#if pageItem.type === 'ellipsis'}<Pagination.Item><Pagination.Ellipsis /></Pagination.Item>
          {:else}<Pagination.Item
              ><Pagination.Link page={pageItem} isActive={activePage === pageItem.value}
                >{pageItem.value}</Pagination.Link
              ></Pagination.Item
            >{/if}
        {/each}
        <Pagination.Item
          ><Pagination.NextButton><ChevronRight aria-hidden="true" /></Pagination.NextButton></Pagination.Item
        >
      </Pagination.Content>
    {/snippet}
  </Pagination.Root>
{/if}
