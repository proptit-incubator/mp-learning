import { BaseApi, classroomio } from '$lib/utils/services/api';
import type { AgendaSessions, AgendaSessionsRequest } from '../utils/types';

export class AgendaSessionsApi extends BaseApi {
  async load(signal: AbortSignal, organizationId: string): Promise<AgendaSessions | null> {
    const result = await this.execute<AgendaSessionsRequest>({
      requestFn: () => classroomio.organization['agenda-sessions'].$get({}, {
        headers: { 'cio-org-id': organizationId },
        init: { signal, cache: 'no-store' }
      }),
      logContext: 'loading own agenda sessions'
    });
    return Array.isArray(result?.data?.items) ? result.data : null;
  }
}
