import { BaseApi, classroomio } from '$lib/utils/services/api';
import type { MyLearningPathsRequest } from '../utils/types';

export class AgendaPathsApi extends BaseApi {
  async load(signal: AbortSignal) {
    const result = await this.execute<MyLearningPathsRequest>({
      requestFn: () => classroomio['learning-paths'].mine.$get({}, { init: { signal } }),
      logContext: 'loading own agenda learning paths'
    });

    return result?.data ?? null;
  }
}
