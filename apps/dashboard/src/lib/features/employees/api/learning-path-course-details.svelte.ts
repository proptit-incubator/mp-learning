import { BaseApi, classroomio } from '$lib/utils/services/api';
import type { LearningPathCourseDetails, LearningPathCourseDetailsRequest } from '../utils/types';

export class LearningPathCourseDetailsApi extends BaseApi {
  courses = $state<LearningPathCourseDetails | null>(null);
  loading = $state(false);
  failed = $state(false);
  #controller: AbortController | null = null;

  async load(pathId: string, employeeId: string, team: boolean) {
    this.cancel();
    const controller = new AbortController();
    this.#controller = controller;
    this.courses = null;
    this.loading = true;
    this.failed = false;
    const query = { team: team ? ('1' as const) : undefined };
    const options = { init: { signal: controller.signal } };
    const result = await this.execute<LearningPathCourseDetailsRequest>({
      requestFn: () =>
        classroomio['learning-paths'][':pathId'].progress[':employeeId'].courses.$get(
          { param: { pathId, employeeId }, query },
          options
        ),
      logContext: 'loading required course details'
    });
    if (controller.signal.aborted) return;

    this.courses = result?.data ?? null;
    this.failed = !result;
    this.loading = false;
  }

  cancel() {
    this.#controller?.abort();
  }
}
