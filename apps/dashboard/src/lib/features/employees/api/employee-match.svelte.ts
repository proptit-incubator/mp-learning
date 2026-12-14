import { BaseApi, classroomio } from '$lib/utils/services/api';
import { snackbar } from '$features/ui/snackbar/store';
import type { EmployeeMatchResult, MatchEmployeesRequest } from '../utils/types';

/** Resolves pasted emails and employee codes to employees; one instance per picker. */
export class EmployeeMatchApi extends BaseApi {
  result = $state<EmployeeMatchResult | null>(null);
  matching = $state(false);

  async match(identifiers: string[]) {
    if (!identifiers.length) {
      this.result = { matched: [], unmatched: [] };

      return;
    }

    this.matching = true;
    await this.execute<MatchEmployeesRequest>({
      requestFn: () => classroomio.employees.match.$post({ json: { identifiers } }),
      logContext: 'matching pasted employees',
      onSuccess: (response) => {
        this.result = response.data;
      },
      onError: () => snackbar.error('employee_paste.errors.match_failed')
    });
    this.matching = false;
  }

  reset() {
    this.result = null;
  }
}
