import { BaseApi, classroomio } from '$lib/utils/services/api';
import type { TrainingRecordData, TrainingRecordRequest } from '../utils/types';

export class TrainingRecordApi extends BaseApi {
  async load(signal: AbortSignal): Promise<TrainingRecordData | null> {
    const result = await this.execute<TrainingRecordRequest>({
      requestFn: () => classroomio.organization['training-record'].$get({}, { init: { signal } }),
      logContext: 'loading own training record'
    });
    if (!result || !Array.isArray(result.data?.items) || signal.aborted) return null;

    return result.data;
  }
}
