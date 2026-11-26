import { BaseApi, classroomio } from '$lib/utils/services/api';
import type { ApplicationFeedbackSuggestion, ApplicationFeedbackSuggestionRequest } from '../utils/types';

export class ApplicationFeedbackSuggestionApi extends BaseApi {
  async load(organizationId: string, signal: AbortSignal): Promise<ApplicationFeedbackSuggestion> {
    const result = await this.execute<ApplicationFeedbackSuggestionRequest>({
      requestFn: () =>
        classroomio.organization['application-feedback'].$get({}, {
          headers: { 'cio-org-id': organizationId },
          init: { signal, cache: 'no-store' }
        }),
      logContext: 'loading own application feedback suggestion'
    });
    return result?.data ?? null;
  }
}
