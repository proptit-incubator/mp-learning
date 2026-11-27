import { BaseApi, classroomio } from '$lib/utils/services/api';
import type {
  CoachStudioInput,
  CoachTurnInput,
  GetCoachStudio,
  SaveCoachStudio,
  SearchCoachCourses,
  SendCoachTurn
} from '../utils/types';

export class CoachApi extends BaseApi {
  async findCourses(search: string) {
    const result = await this.execute<SearchCoachCourses>({
      requestFn: () => classroomio['learning-paths'].courses.$get({ query: { search } }),
      logContext: 'finding courses for Coach Studio'
    });
    return result?.data ?? [];
  }

  async loadStudio() {
    const result = await this.execute<GetCoachStudio>({
      requestFn: () => classroomio.coach.studio.$get(),
      logContext: 'loading Coach Studio'
    });
    return result?.data;
  }

  async saveStudio(input: CoachStudioInput) {
    const result = await this.execute<SaveCoachStudio>({
      requestFn: () => classroomio.coach.studio.$put({ json: input }),
      logContext: 'saving Coach Studio'
    });
    return result?.data;
  }

  async transcribe(audio: string, signal: AbortSignal) {
    const result = await this.execute<typeof classroomio.coach.transcribe.$post>({
      requestFn: () => classroomio.coach.transcribe.$post({ json: { audio } }, { init: { signal } }),
      logContext: 'transcribing coaching message'
    });
    return result?.data.text;
  }

  async send(input: CoachTurnInput, signal: AbortSignal) {
    const result = await this.execute<SendCoachTurn>({
      requestFn: () => classroomio.coach.turn.$post({ json: input }, { init: { signal } }),
      logContext: 'sending coaching message'
    });
    return result?.data;
  }
}
