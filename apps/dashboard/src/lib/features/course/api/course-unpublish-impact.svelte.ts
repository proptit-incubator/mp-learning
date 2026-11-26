import { BaseApi, classroomio } from '$lib/utils/services/api';
import type { CourseUnpublishImpact, GetCourseUnpublishImpactRequest } from '../utils/types';

export class CourseUnpublishImpactApi extends BaseApi {
  impact = $state<CourseUnpublishImpact | null>(null);
  loadState = $state<'loading' | 'ready' | 'error'>('loading');
  #controller = new AbortController();

  async load(courseId: string, organizationId: string) {
    if (this.isLoading) return;

    this.loadState = 'loading';
    this.impact = null;
    const signal = this.#controller.signal;
    const result = await this.execute<GetCourseUnpublishImpactRequest>({
      requestFn: () =>
        classroomio.course[':courseId']['unpublish-impact'].$get(
          { param: { courseId } },
          { headers: { 'cio-org-id': organizationId }, init: { signal, cache: 'no-store' } }
        ),
      logContext: 'loading course unpublish impact'
    });
    if (signal.aborted) return;

    this.impact = result?.data ?? null;
    this.loadState = result ? 'ready' : 'error';
  }

  cancel() {
    this.#controller.abort();
  }
}
