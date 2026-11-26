import { BaseApi, classroomio } from '$lib/utils/services/api';
import { ZCourseTrainingFeedback } from '@cio/utils/validation/course';
import type {
  CourseTrainingFeedback,
  GetCourseTrainingFeedbackRequest,
  SaveCourseTrainingFeedbackRequest
} from '../utils/types';

const endpoint = classroomio.course[':courseId']['training-feedback'];

export class TrainingFeedbackApi extends BaseApi {
  feedback = $state<CourseTrainingFeedback | null>(null);
  usefulness = $state<number | undefined>();
  confidence = $state<number | undefined>();
  saveFailed = $state(false);
  #controller = new AbortController();

  get canSave() {
    return (
      this.feedback?.available &&
      !this.isLoading &&
      this.usefulness !== undefined &&
      this.confidence !== undefined &&
      (this.usefulness !== this.feedback.rating?.usefulness || this.confidence !== this.feedback.rating?.confidence)
    );
  }

  get isSaved() {
    return (
      !!this.feedback?.rating &&
      this.usefulness === this.feedback.rating.usefulness &&
      this.confidence === this.feedback.rating.confidence
    );
  }

  cancel() {
    this.#controller.abort();
  }

  async load(courseId: string, retryPending: boolean) {
    const signal = this.#controller.signal;
    const retryDelays = retryPending ? [0, 500, 1500] : [0];
    for (const delay of retryDelays) {
      if (delay) await new Promise<void>((resolve) => setTimeout(resolve, delay));
      if (signal.aborted) return;

      const result = await this.execute<GetCourseTrainingFeedbackRequest>({
        requestFn: () => endpoint.$get({ param: { courseId } }, { init: { signal } }),
        logContext: 'loading training feedback'
      });
      if (!result || signal.aborted) return;

      this.feedback = result.data;
      if (result.data.available) {
        this.usefulness = result.data.rating?.usefulness;
        this.confidence = result.data.rating?.confidence;
        return;
      }
    }
  }

  async save(courseId: string) {
    if (!this.canSave) return;

    const rating = ZCourseTrainingFeedback.safeParse({ usefulness: this.usefulness, confidence: this.confidence });
    if (!rating.success) return;

    const signal = this.#controller.signal;
    this.saveFailed = false;
    const result = await this.execute<SaveCourseTrainingFeedbackRequest>({
      requestFn: () => endpoint.$put({ param: { courseId }, json: rating.data }, { init: { signal } }),
      logContext: 'saving training feedback'
    });
    if (signal.aborted) return;

    if (result) this.feedback = result.data;
    else this.saveFailed = true;
  }
}
