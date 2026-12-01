import { BaseApi, classroomio } from '$lib/utils/services/api';
import { toggleConfetti } from '$features/ui/confetti/store';
import { courseApi } from './course.svelte';
import { lessonApi } from './lesson.svelte';
import { updateLessonCompletionInCourseContent } from '../utils/content-completion';
import type { GetLessonPracticeRequest, LessonPracticeStatus, SyncLessonPracticeRequest } from '../utils/types';

/** The practice-call requirement of a `practice_pass` lesson and the learner's standing on it. */
export class LessonPracticeApi extends BaseApi {
  lessonId = $state<string | null>(null);
  status = $state<LessonPracticeStatus | null>(null);

  /** Loads the lesson's practice status; when `syncCompletion` is set, first completes it if a past call passed. */
  async load(courseId: string, lessonId: string, syncCompletion: boolean) {
    if (this.lessonId !== lessonId) {
      this.lessonId = lessonId;
      this.status = null;
    }

    if (syncCompletion) {
      await this.#sync(courseId, lessonId);
    }

    await this.execute<GetLessonPracticeRequest>({
      requestFn: () =>
        classroomio.course[':courseId'].lesson[':lessonId'].practice.$get({
          param: { courseId, lessonId }
        }),
      logContext: 'fetching lesson practice status',
      onSuccess: (response) => {
        if (this.lessonId !== lessonId) return;

        this.status = response.data;
      }
    });
  }

  async #sync(courseId: string, lessonId: string) {
    await this.execute<SyncLessonPracticeRequest>({
      requestFn: () =>
        classroomio.course[':courseId'].lesson[':lessonId'].practice.sync.$post({
          param: { courseId, lessonId }
        }),
      logContext: 'syncing lesson practice completion',
      onSuccess: (response) => {
        if (!response.data.didJustComplete) return;

        toggleConfetti();
        setTimeout(() => toggleConfetti(), 3000);

        if (courseApi.course?.content) {
          courseApi.course = updateLessonCompletionInCourseContent(courseApi.course, lessonId, true);
        }

        if (lessonApi.lesson?.id === lessonId) {
          lessonApi.lesson = { ...lessonApi.lesson, isComplete: true };
        }
      }
    });
  }
}

export const lessonPracticeApi = /* @__PURE__ */ new LessonPracticeApi();
