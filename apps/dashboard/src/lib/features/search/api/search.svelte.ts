import type {
  GroupedSearchResults,
  SearchLmsData,
  SearchLmsRequest,
  SearchOrgData,
  SearchOrgRequest,
  SearchResultItem,
  SearchScope
} from '../utils/types';
import { BaseApi, classroomio } from '$lib/utils/services/api';
import { currentOrg } from '$lib/utils/store/org';
import { profile } from '$lib/utils/store/user';
import { get } from 'svelte/store';
import { searchStore } from '../store/search-store.svelte';

const SEARCH_DEBOUNCE_MS = 200;

function emptyResults(): GroupedSearchResults {
  return {
    course: [],
    'quick-reference': [],
    tag: [],
    audience: [],
    nav: [],
    settings: []
  };
}

function summarize(value?: string | null) {
  return value?.trim() || undefined;
}

class SearchApi extends BaseApi {
  query = $state('');
  results = $state<GroupedSearchResults>(emptyResults());
  lmsLoading = $state(false);
  private quickReferenceContext = $state('');

  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private activeSearchController: AbortController | null = null;

  clearResults() {
    this.results = emptyResults();
  }

  getQuickReferences(query: string, organizationId: string, profileId: string) {
    if (this.query !== query || this.quickReferenceContext !== `${organizationId}:${profileId}`) return [];

    return this.results['quick-reference'];
  }

  cancelSearch() {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }

    this.debounceTimer = null;
    this.activeSearchController?.abort();
    this.activeSearchController = null;
    this.query = '';
    this.quickReferenceContext = '';
    this.results['quick-reference'] = [];
    this.lmsLoading = false;
  }

  runSearch(query: string, currentOrgPath: string, scope: SearchScope, organizationId = '', profileId = '') {
    this.cancelSearch();
    this.query = query;

    const trimmedQuery = query.trim();
    if (!trimmedQuery || (scope === 'lms' && (!organizationId || !profileId))) {
      this.clearResults();
      this.isLoading = false;
      return;
    }

    if (scope === 'lms') this.lmsLoading = true;
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      void this.fetchSearchResults(trimmedQuery, currentOrgPath, scope, organizationId, profileId);
    }, SEARCH_DEBOUNCE_MS);
  }

  private async fetchSearchResults(
    query: string,
    currentOrgPath: string,
    scope: SearchScope,
    organizationId: string,
    profileId: string
  ) {
    const requestController = new AbortController();
    this.activeSearchController = requestController;

    if (scope === 'lms') {
      const isCurrent = () =>
        this.activeSearchController === requestController &&
        !requestController.signal.aborted &&
        searchStore.isOpen &&
        searchStore.scope === 'lms' &&
        get(currentOrg).id === organizationId &&
        get(profile).id === profileId;

      await this.execute<SearchLmsRequest>({
        requestFn: () =>
          classroomio.organization.search.lms.$get(
            {
              query: {
                q: query,
                limit: '5'
              }
            },
            {
              init: {
                signal: requestController.signal,
                cache: 'no-store',
                headers: { 'cio-org-id': organizationId }
              }
            }
          ),
        logContext: 'searching LMS',
        onSuccess: (response) => {
          if (!isCurrent()) return;

          this.results = mapLmsSearchResults(response.data);
          this.quickReferenceContext = `${organizationId}:${profileId}`;
        }
      });

      if (this.activeSearchController === requestController) {
        this.activeSearchController = null;
        this.lmsLoading = false;
      }

      return;
    }

    await this.execute<SearchOrgRequest>({
      requestFn: () =>
        classroomio.organization.search.$get(
          {
            query: {
              q: query,
              limit: '5'
            }
          },
          {
            init: {
              signal: requestController.signal
            }
          }
        ),
      logContext: 'searching organization',
      onSuccess: (response) => {
        if (this.activeSearchController !== requestController || requestController.signal.aborted) return;

        this.results = mapSearchResults(response.data, currentOrgPath);
      }
    });

    if (this.activeSearchController === requestController) {
      this.activeSearchController = null;
    }
  }
}

function mapSearchResults(data: SearchOrgData, currentOrgPath: string): GroupedSearchResults {
  const results = emptyResults();

  results.course = data.courses.map(
    (course): SearchResultItem => ({
      kind: 'course',
      id: course.id,
      title: course.title,
      subtitle: summarize(course.description),
      url: `/courses/${course.id}`
    })
  );

  results.tag = data.tags.map(
    (tag): SearchResultItem => ({
      kind: 'tag',
      id: tag.id,
      title: tag.name,
      subtitle: tag.kind === 'tag' ? tag.groupName : undefined,
      url: `${currentOrgPath}/tags`
    })
  );

  results.audience = data.audience.map(
    (member): SearchResultItem => ({
      kind: 'audience',
      id: String(member.memberId),
      title: member.name,
      subtitle: member.email,
      url: `${currentOrgPath}/employees?search=${encodeURIComponent(member.email || member.name)}`
    })
  );

  return results;
}

function mapLmsSearchResults(data: SearchLmsData): GroupedSearchResults {
  const results = emptyResults();

  results.course = data.courses.map(
    (course): SearchResultItem => ({
      kind: 'course',
      id: course.id,
      title: course.title,
      subtitle: summarize(course.description),
      url: `/courses/${course.id}`
    })
  );

  results['quick-reference'] = data.quickReferences.map(
    (card): SearchResultItem => ({
      kind: 'quick-reference',
      id: card.courseId,
      title: card.title,
      subtitle: card.courseTitle,
      url: `/lms/quick-reference?courseId=${encodeURIComponent(card.courseId)}`
    })
  );

  return results;
}

export const searchApi = new SearchApi();
