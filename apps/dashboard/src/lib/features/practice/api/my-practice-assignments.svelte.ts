import { BaseApi, classroomio } from '$lib/utils/services/api';
import type { GetMyPracticeAssignmentsRequest } from '../utils/types';

export class MyPracticeAssignmentsApi extends BaseApi {
  async load(signal: AbortSignal, limit?: number) {
    const query = limit === undefined ? {} : { limit: String(limit) };
    const result = await this.execute<GetMyPracticeAssignmentsRequest>({
      requestFn: () => classroomio.practice.home.assignments.mine.$get({ query }, { init: { signal } }),
      logContext: 'loading own practice assignments'
    });

    return result?.data ?? null;
  }
}
