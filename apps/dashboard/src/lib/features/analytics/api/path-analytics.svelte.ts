import { BaseApi, classroomio } from '$lib/utils/services/api';
import type { PathAnalytics, PathAnalyticsRequest } from '../utils/types';

/** Learning path standings for the training analytics page, kept in step with its department filter. */
export class PathAnalyticsApi extends BaseApi {
  data = $state<PathAnalytics | null>(null);
  loading = $state(true);
  failed = $state(false);
  #controller: AbortController | null = null;

  async load(departmentId = '') {
    this.#controller?.abort();
    const controller = new AbortController();
    this.#controller = controller;
    this.loading = true;
    this.failed = false;
    const query = departmentId ? { departmentId } : {};
    const result = await this.execute<PathAnalyticsRequest>({
      requestFn: () =>
        classroomio['onboarding-paths'].analytics.$get({ query }, { init: { signal: controller.signal } }),
      logContext: 'loading learning path analytics',
      onSuccess: (response) => {
        if (controller.signal.aborted) return;

        this.data = response.data;
      }
    });
    if (controller.signal.aborted) return;

    this.failed = !result;
    this.loading = false;
  }

  cancel() {
    this.#controller?.abort();
  }
}
