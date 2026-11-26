import { get } from 'svelte/store';
import { BaseApi, classroomio } from '$lib/utils/services/api';
import { currentOrg } from '$lib/utils/store/org';
import { profile } from '$lib/utils/store/user';
import type {
  GetPendingPracticeResultsRequest,
  GetPracticeResultsRequest,
  PendingPracticeResults,
  PracticeResult,
  PracticeResultsFilters
} from '../utils/types';

export class PracticeResultsApi extends BaseApi {
  organizationId = $state('');
  profileId = $state('');
  recent = $state<PracticeResult[] | null>(null);
  pending = $state<PendingPracticeResults | null>(null);
  scenarioOptions = $state<PendingPracticeResults['scenarioOptions'] | null>(null);
  filters = $state<PracticeResultsFilters>({});
  pendingPage = $state(1);
  isLoadingRecent = $state(false);
  isLoadingPending = $state(false);
  private recentRequestId = 0;
  private pendingRequestId = 0;

  loadScope(organizationId: string, profileId: string, pendingPage: number, filters: PracticeResultsFilters = {}) {
    this.organizationId = organizationId;
    this.profileId = profileId;
    this.recent = null;
    this.pending = null;
    this.scenarioOptions = null;
    this.filters = { ...filters };
    this.pendingPage = pendingPage;
    this.isLoadingRecent = false;
    this.isLoadingPending = false;
    this.recentRequestId += 1;
    this.pendingRequestId += 1;
    if (!organizationId || !profileId) return;

    void this.loadRecent();
    void this.loadPending(pendingPage);
  }

  async loadRecent() {
    const organizationId = this.organizationId;
    const profileId = this.profileId;
    if (!this.isCurrentScope(organizationId, profileId)) return;

    const requestId = ++this.recentRequestId;
    this.isLoadingRecent = true;
    this.recent = null;
    const result = await this.execute<GetPracticeResultsRequest>({
      requestFn: () => classroomio.practice.calls.results.$get(),
      logContext: 'fetching practice results'
    });

    if (requestId !== this.recentRequestId || !this.isCurrentScope(organizationId, profileId)) return;

    this.recent = result?.data ?? null;
    this.isLoadingRecent = false;
  }

  async loadPending(page = this.pendingPage, filters = this.filters) {
    const organizationId = this.organizationId;
    const profileId = this.profileId;
    if (!this.isCurrentScope(organizationId, profileId)) return;

    const requestId = ++this.pendingRequestId;
    this.isLoadingPending = true;
    this.pendingPage = page;
    this.pending = null;
    this.filters = { ...filters };
    const query = {
      page: String(page),
      ...(filters.scenarioId ? { scenarioId: filters.scenarioId } : {}),
      ...(filters.waiting48h ? { waiting48h: 'true' as const } : {})
    };
    const result = await this.execute<GetPendingPracticeResultsRequest>({
      requestFn: () => classroomio.practice.calls.results.pending.$get({ query }),
      logContext: 'fetching pending practice results'
    });

    if (requestId !== this.pendingRequestId || !this.isCurrentScope(organizationId, profileId)) return;

    this.pending = result?.data ?? null;
    if (this.pending) this.scenarioOptions = this.pending.scenarioOptions;
    this.pendingPage = this.pending?.page ?? page;
    this.isLoadingPending = false;
  }

  private isCurrentScope(organizationId: string, profileId: string) {
    return Boolean(organizationId && profileId && get(currentOrg).id === organizationId && get(profile).id === profileId);
  }
}
