import { BaseApi, classroomio } from '$lib/utils/services/api';
import type { GetWithdrawalHistoryRequest, WithdrawalHistory } from '../utils/types';

export class WithdrawalHistoryApi extends BaseApi {
  history = $state<WithdrawalHistory | null>(null);
  loadState = $state<'loading' | 'ready' | 'error'>('loading');
  page = $state(1);
  #controller = new AbortController();

  async load(courseId: string, organizationId: string, page: number) {
    this.#controller.abort();
    this.#controller = new AbortController();
    const signal = this.#controller.signal;
    this.page = page;
    this.history = null;
    this.loadState = 'loading';

    const response = await this.execute<GetWithdrawalHistoryRequest>({
      requestFn: () =>
        classroomio.course[':courseId'].members.enrollments['withdrawal-history'].$get(
          { param: { courseId }, query: { page: String(page) } },
          { headers: { 'cio-org-id': organizationId }, init: { signal, cache: 'no-store' } }
        ),
      logContext: 'loading course withdrawal history'
    });
    if (signal.aborted) return;

    this.history = response?.data ?? null;
    this.loadState = response ? 'ready' : 'error';
  }

  cancel() {
    this.#controller.abort();
  }
}
