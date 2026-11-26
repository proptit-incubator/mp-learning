import { goto } from '$app/navigation';
import { BaseApiWithErrors, classroomio } from '$lib/utils/services/api';
import { snackbar } from '$features/ui/snackbar/store';
import type {
  LibraryCourse,
  LibraryPagination,
  LibraryQuery,
  LibraryRequest,
  LibraryEnrollRequest
} from '../utils/types';

export class LibraryApi extends BaseApiWithErrors {
  courses = $state<LibraryCourse[] | null>(null);
  pagination = $state<LibraryPagination | null>(null);
  isLibraryLoading = $state(true);
  loadFailed = $state(false);
  isEnrolling = $state(false);
  enrollmentFailed = $state(false);
  #controller: AbortController | null = null;
  #scope: string | null = null;

  async loadLibrary(query: LibraryQuery, scope: string) {
    this.#controller?.abort();
    if (scope !== this.#scope) {
      this.#scope = scope;
      this.courses = null;
      this.pagination = null;
    }
    const controller = new AbortController();
    this.#controller = controller;
    this.isLibraryLoading = true;
    this.loadFailed = false;
    const requestQuery = {
      limit: String(query.limit ?? 12),
      page: String(query.page ?? 1),
      search: query.search,
      skill: query.skill,
      saved: query.saved,
      sort: query.sort
    };
    const result = await this.execute<LibraryRequest>({
      requestFn: () =>
        classroomio.organization.courses.library.$get({ query: requestQuery }, { init: { signal: controller.signal } }),
      logContext: 'fetching training library',
      onSuccess: (response) => {
        if (controller.signal.aborted) return;

        this.courses = response.data;
        this.pagination = response.pagination;
      }
    });
    if (controller.signal.aborted) return;

    this.loadFailed = !result;
    this.isLibraryLoading = false;
  }

  async enroll(course: LibraryCourse) {
    if (this.isEnrolling) return;

    this.isEnrolling = true;
    this.enrollmentFailed = false;
    try {
      const result = await this.execute<LibraryEnrollRequest>({
        requestFn: () => classroomio.course[':courseId'].enroll.$post({ param: { courseId: course.id }, json: {} }),
        logContext: 'enrolling in internal training',
        onSuccess: () => snackbar.success('training_library.enrolled_success'),
        onError: () => {
          this.enrollmentFailed = true;
        }
      });
      if (!result) {
        this.enrollmentFailed = true;
        return;
      }

      course.hasAccess = true;
      course.isEnrolled = true;
      course.canSelfEnroll = false;
      await goto(result.data.redirectTo);
    } finally {
      this.isEnrolling = false;
    }
  }

  cancel() {
    this.#controller?.abort();
  }

  clear() {
    this.cancel();
    this.#scope = null;
    this.courses = null;
    this.pagination = null;
    this.loadFailed = false;
  }
}
