import { BaseApi, classroomio } from '$lib/utils/services/api';
import { ZCourseApplicationFeedback } from '@cio/utils/validation/course';
import type {
  CourseApplicationFeedback,
  GetCourseApplicationFeedbackRequest,
  SaveCourseApplicationFeedbackRequest
} from '../utils/types';

const endpoint = classroomio.course[':courseId']['training-feedback']['follow-up'];
export const applicationFrequencyChoices = [1, 2, 3, 4, 5, 0];

export class ApplicationFeedbackApi extends BaseApi {
  feedback = $state<CourseApplicationFeedback | null>(null);
  selected = $state('');
  saveFailed = $state(false);
  #controller = new AbortController();

  get canSave() {
    return (
      !!this.feedback?.completionId &&
      this.feedback.frequency === null &&
      this.selected !== '' &&
      !this.isLoading
    );
  }

  cancel() {
    this.#controller.abort();
  }

  async load(courseId: string) {
    const signal = this.#controller.signal;
    const result = await this.execute<GetCourseApplicationFeedbackRequest>({
      requestFn: () => endpoint.$get({ param: { courseId } }, { init: { signal } }),
      logContext: 'loading application feedback'
    });
    if (signal.aborted) return;

    if (result?.data.completionId !== this.feedback?.completionId) this.selected = '';
    this.feedback = result?.data ?? null;
  }

  async save(courseId: string) {
    if (!this.canSave) return;

    const frequency = applicationFrequencyChoices.find((choice) => String(choice) === this.selected);
    const feedback = ZCourseApplicationFeedback.safeParse({ completionId: this.feedback?.completionId, frequency });
    if (!feedback.success) return;

    const signal = this.#controller.signal;
    this.saveFailed = false;
    const result = await this.execute<SaveCourseApplicationFeedbackRequest>({
      requestFn: () => endpoint.$put({ param: { courseId }, json: feedback.data }, { init: { signal } }),
      logContext: 'saving application feedback'
    });
    if (signal.aborted) return;

    if (result) this.feedback = result.data;
    else {
      this.saveFailed = true;
      await this.load(courseId);
    }
  }
}
