import { BaseApi, classroomio } from '$lib/utils/services/api';
import type { CourseFeedbackQuarter, CourseFeedbackReport, CourseFeedbackReportRequest } from '../utils/types';

export class CourseFeedbackReportApi extends BaseApi {
  report = $state<CourseFeedbackReport | null>(null);
  quarterOffset = $state<CourseFeedbackQuarter>('0');
  loading = $state(true);
  failed = $state(false);
  #controller: AbortController | null = null;

  async load(quarterOffset: CourseFeedbackQuarter = this.quarterOffset) {
    this.cancel();
    const controller = new AbortController();
    this.#controller = controller;
    this.quarterOffset = quarterOffset;
    this.report = null;
    this.loading = true;
    this.failed = false;
    const query = { quarterOffset };
    const options = { init: { signal: controller.signal } };
    const result = await this.execute<CourseFeedbackReportRequest>({
      requestFn: () => classroomio.dash['learning-analytics']['course-feedback'].$get({ query }, options),
      logContext: 'loading course feedback report',
      onSuccess: (response) => {
        if (!controller.signal.aborted) this.report = response.data;
      }
    });
    if (controller.signal.aborted) return;

    this.failed = !result;
    this.loading = false;
  }

  cancel() {
    this.#controller?.abort();
  }
}
