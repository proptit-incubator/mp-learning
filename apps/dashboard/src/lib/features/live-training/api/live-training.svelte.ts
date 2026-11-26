import { BaseApi, classroomio } from '$lib/utils/services/api';
import type {
  LiveTrainingMode,
  LiveTrainingRequest,
  LiveTrainingRoster,
  LiveTrainingRosterQuery,
  LiveTrainingRosterRequest,
  LiveTrainingSession
} from '../utils/types';

export class LiveTrainingApi extends BaseApi {
  async load(mode: LiveTrainingMode, signal: AbortSignal): Promise<LiveTrainingSession[] | null> {
    const result = await this.execute<LiveTrainingRequest>({
      requestFn: () =>
        classroomio.organization['live-training'].$get(
          { query: mode === 'upcoming' ? {} : { mode } },
          { init: { signal } }
        ),
      logContext: 'loading live training schedule'
    });

    return result && Array.isArray(result.data) && !signal.aborted ? result.data : null;
  }
}

export class LiveTrainingRosterApi extends BaseApi {
  async load(query: LiveTrainingRosterQuery, signal: AbortSignal): Promise<LiveTrainingRoster | null> {
    const result = await this.execute<LiveTrainingRosterRequest>({
      requestFn: () =>
        classroomio.organization['live-training'].roster.$get({ query }, { init: { signal } }),
      logContext: 'loading live training confirmation roster'
    });

    return result && !signal.aborted ? result.data : null;
  }
}
