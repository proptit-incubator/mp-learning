import { get } from 'svelte/store';
import { BaseApi, classroomio } from '$lib/utils/services/api';
import { currentOrg } from '$lib/utils/store/org';
import { profile } from '$lib/utils/store/user';
import type { CoachingFeedback, GetCoachingFeedbackRequest } from '../utils/types';

export class CoachingFeedbackApi extends BaseApi {
  organizationId = $state('');
  profileId = $state('');
  data = $state<CoachingFeedback | null>(null);
  page = $state(1);
  failed = $state(false);
  private controller: AbortController | undefined;

  cancel() {
    this.controller?.abort();
  }

  loadScope(organizationId: string, profileId: string) {
    this.cancel();
    this.organizationId = organizationId;
    this.profileId = profileId;
    this.data = null;
    this.page = 1;
    this.failed = false;
    if (organizationId && profileId) void this.loadPage();
  }

  async loadPage(page = this.page) {
    const organizationId = this.organizationId;
    const profileId = this.profileId;
    if (!organizationId || !profileId || get(currentOrg).id !== organizationId || get(profile).id !== profileId) return;

    this.cancel();
    const controller = new AbortController();
    this.controller = controller;
    this.page = page;
    this.data = null;
    this.failed = false;

    const result = await this.execute<GetCoachingFeedbackRequest>({
      requestFn: () =>
        classroomio.practice.calls['coaching-feedback'].$get(
          { query: { page: String(page) } },
          { init: { signal: controller.signal } }
        ),
      logContext: 'loading coaching feedback'
    });

    if (controller.signal.aborted || get(currentOrg).id !== organizationId || get(profile).id !== profileId) return;

    this.data = result?.data ?? null;
    this.page = this.data?.page ?? page;
    this.failed = !this.data;
  }
}
