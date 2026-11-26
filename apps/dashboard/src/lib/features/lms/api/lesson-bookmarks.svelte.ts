import { BaseApi, classroomio } from '$lib/utils/services/api';
import { ApiError } from '$lib/utils/services/api/types';
import { ErrorCodes } from '@cio/utils/constants';
import { get } from 'svelte/store';
import { currentOrg } from '$lib/utils/store/org';
import { profile } from '$lib/utils/store/user';
import type {
  LessonBookmarkItem,
  LessonBookmarkRequest,
  LessonBookmarksRequest,
  SetLessonBookmarkRequest
} from '../utils/types';

const endpoint = classroomio.organization['lesson-bookmarks'];

export class LessonBookmarksApi extends BaseApi {
  saved = $state<boolean | null>(null);
  items = $state<LessonBookmarkItem[] | null>(null);
  page = $state(1);
  hasMore = $state(false);
  unavailable = $state(false);
  loadFailed = $state(false);
  mutationError = $state('');
  pendingLessonId = $state<string | null>(null);
  #controller = new AbortController();
  #organizationId = get(currentOrg).id;
  #profileId = get(profile).id;
  #status = 0;

  cancel() {
    this.#controller.abort();
  }

  #isActive() {
    return (
      !this.#controller.signal.aborted &&
      get(currentOrg).id === this.#organizationId &&
      get(profile).id === this.#profileId
    );
  }

  async #request(request: () => Promise<Response>) {
    this.#status = 0;
    try {
      return await request();
    } catch (error) {
      if (error instanceof ApiError) this.#status = error.status ?? 0;

      throw error;
    }
  }

  async loadLesson(lessonId: string) {
    const signal = this.#controller.signal;
    if (!this.#isActive() || this.isLoading) return;

    this.loadFailed = false;
    const result = await this.execute<LessonBookmarkRequest>({
      requestFn: () => this.#request(() => endpoint[':lessonId'].$get({ param: { lessonId } }, { init: { signal } })),
      logContext: 'fetching saved lesson state'
    });
    if (!this.#isActive()) return;

    this.unavailable = this.#status === 404 || this.#status === 403;
    if (result?.data.lessonId === lessonId) {
      this.saved = result.data.saved;
    } else {
      this.loadFailed = !this.unavailable;
    }
  }

  async loadPage(page = 1) {
    const signal = this.#controller.signal;
    if (!this.#isActive() || this.isLoading || this.pendingLessonId) return;

    this.page = page;
    this.items = null;
    this.hasMore = false;
    this.loadFailed = false;
    this.unavailable = false;
    this.mutationError = '';
    let unavailable = false;
    const result = await this.execute<LessonBookmarksRequest>({
      requestFn: () => this.#request(() => endpoint.$get({ query: { page: String(page) } }, { init: { signal } })),
      logContext: 'fetching saved lessons',
      onError: (error) => {
        unavailable =
          this.#status === 403 &&
          typeof error === 'object' &&
          error !== null &&
          'code' in error &&
          error.code === ErrorCodes.LESSON_BOOKMARKS_UNAVAILABLE;
      }
    });
    if (!this.#isActive()) return;

    if (!result) {
      this.unavailable = unavailable;
      this.loadFailed = !unavailable;
      return;
    }

    if (!result.data.items.length && page > 1) {
      await this.loadPage(page - 1);
      return;
    }

    this.items = result.data.items;
    this.hasMore = result.data.hasMore;
  }

  async #setSaved(lessonId: string, saved: boolean) {
    const signal = this.#controller.signal;
    if (!this.#isActive() || this.isLoading || this.pendingLessonId) return;

    this.pendingLessonId = lessonId;
    this.mutationError = '';
    const result = await this.execute<SetLessonBookmarkRequest>({
      requestFn: () =>
        this.#request(() => endpoint[':lessonId'].$put({ param: { lessonId }, json: { saved } }, { init: { signal } })),
      logContext: 'updating saved lesson'
    });
    if (!this.#isActive()) return;

    this.pendingLessonId = null;
    if (result?.data.lessonId === lessonId && result.data.saved === saved) return result.data;

    this.mutationError = this.#status === 409 ? 'lesson_bookmarks.limit' : 'lesson_bookmarks.update_error';
  }

  async toggleLesson(lessonId: string) {
    if (this.saved === null || this.unavailable || this.isLoading || this.pendingLessonId) return;

    const result = await this.#setSaved(lessonId, !this.saved);
    if (!this.#isActive()) return;

    if (result) {
      this.saved = result.saved;
    } else if (this.#status === 403 || this.#status === 404) {
      this.unavailable = true;
    }
  }

  async removeLesson(lessonId: string) {
    if (!this.items?.some((item) => item.lessonId === lessonId)) return;

    const result = await this.#setSaved(lessonId, false);
    if (!result || !this.#isActive()) return;

    await this.loadPage(this.page);
  }
}
