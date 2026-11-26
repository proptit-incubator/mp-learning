import { get } from 'svelte/store';
import { BaseApi, classroomio } from '$lib/utils/services/api';
import { ApiError, type RequestConfig } from '$lib/utils/services/api/types';
import { currentOrg } from '$lib/utils/store/org';
import type { TPracticeAssignmentUpdate, TPracticeFollowUpStatus } from '@cio/utils/validation/practice';
import type { GetTeamPracticeFollowUpRequest, UpdateTeamPracticeAssignmentRequest } from '../utils/types';

export class PracticeFollowUpApi extends BaseApi {
  async load(status: TPracticeFollowUpStatus, page: number, signal: AbortSignal) {
    const result = await this.execute<GetTeamPracticeFollowUpRequest>({
      requestFn: () =>
        classroomio.practice.home.assignments['follow-up'].$get(
          { query: { status, page: String(page) } },
          { init: { signal } }
        ),
      logContext: 'loading team practice follow-up'
    });

    return result?.data ?? null;
  }

  async update(organizationId: string, assignmentId: string, fields: TPracticeAssignmentUpdate, signal: AbortSignal) {
    if (get(currentOrg).id !== organizationId || signal.aborted) return 'stale';

    let stale = false;
    const init: RequestConfig = { signal, retries: 0 };
    const result = await this.execute<UpdateTeamPracticeAssignmentRequest>({
      requestFn: async () => {
        try {
          const response = await classroomio.practice.home.assignments[':assignmentId'].$patch(
            { param: { assignmentId }, json: fields },
            { init }
          );
          stale = [403, 404, 409].includes(response.status);
          return response;
        } catch (error) {
          stale = error instanceof ApiError && [403, 404, 409].includes(error.status ?? 0);
          throw error;
        }
      },
      logContext: 'updating team practice assignment'
    });

    if (stale || signal.aborted || get(currentOrg).id !== organizationId) return 'stale';

    return result?.data.id === assignmentId ? 'saved' : 'failed';
  }
}
