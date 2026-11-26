import { BaseApi, classroomio } from '$lib/utils/services/api';
import { ApiError } from '$lib/utils/services/api/types';
import { currentOrg } from '$lib/utils/store/org';
import { profile } from '$lib/utils/store/user';
import { get } from 'svelte/store';
import type { SetQuickReferenceFavoriteRequest } from '../utils/types';

const endpoint = classroomio.course[':courseId']['quick-reference'].favorite;

export class QuickReferenceFavoriteApi extends BaseApi {
  pendingCourseId = $state<string | null>(null);
  failedCourseId = $state<string | null>(null);
  unavailable = false;
  #controller = new AbortController();
  #organizationId = get(currentOrg).id;
  #profileId = get(profile).id;

  cancel() {
    this.#controller.abort();
  }

  isActive() {
    return (
      !this.#controller.signal.aborted &&
      !!this.#organizationId &&
      !!this.#profileId &&
      get(currentOrg).id === this.#organizationId &&
      get(profile).id === this.#profileId
    );
  }

  async setSaved(courseId: string, saved: boolean) {
    if (!this.isActive() || this.pendingCourseId) return;

    this.pendingCourseId = courseId;
    this.failedCourseId = null;
    this.unavailable = false;
    const signal = this.#controller.signal;
    const result = await this.execute<SetQuickReferenceFavoriteRequest>({
      requestFn: async () => {
        try {
          const response = await endpoint.$put({ param: { courseId }, json: { saved } }, { init: { signal } });
          this.unavailable = response.status === 403 || response.status === 404;
          return response;
        } catch (error) {
          if (error instanceof ApiError) this.unavailable = error.status === 403 || error.status === 404;
          throw error;
        }
      },
      logContext: 'updating quick reference favorite'
    });
    if (!this.isActive()) return;

    this.pendingCourseId = null;
    if (result?.data.courseId === courseId && result.data.saved === saved) return result.data;

    this.failedCourseId = courseId;
  }
}
