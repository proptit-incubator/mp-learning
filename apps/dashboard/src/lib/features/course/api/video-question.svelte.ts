import { BaseApiWithErrors, classroomio } from '$lib/utils/services/api';
import { snackbar } from '$features/ui/snackbar/store';
import type { TLessonVideoQuestionInput } from '@cio/utils/validation/lesson';

import type {
  AnswerLessonVideoQuestionRequest,
  LearnerVideoQuestion,
  ListLessonVideoQuestionsRequest,
  ManagedVideoQuestion,
  ManageLessonVideoQuestionsRequest,
  ReplaceLessonVideoQuestionsRequest,
  VideoQuestionAnswerResult
} from '../utils/types';

/**
 * Checkpoint questions shown at timestamps of a lesson's uploaded videos: the learner view (answer key redacted)
 * and the editor view (full rows).
 */
export class LessonVideoQuestionApi extends BaseApiWithErrors {
  learnerLessonId = $state<string | null>(null);
  learnerQuestions = $state<LearnerVideoQuestion[]>([]);
  managedLessonId = $state<string | null>(null);
  managedQuestions = $state<ManagedVideoQuestion[]>([]);
  #learnerRequest: Promise<void> | null = null;
  #managedRequest: Promise<void> | null = null;

  /** Loads the learner view once per lesson; concurrent callers share the request. */
  loadLearner(courseId: string, lessonId: string): Promise<void> {
    if (this.learnerLessonId === lessonId && this.#learnerRequest) return this.#learnerRequest;

    this.learnerLessonId = lessonId;
    this.learnerQuestions = [];
    this.#learnerRequest = this.#fetchLearner(courseId, lessonId);

    return this.#learnerRequest;
  }

  async #fetchLearner(courseId: string, lessonId: string) {
    await this.execute<ListLessonVideoQuestionsRequest>({
      requestFn: () =>
        classroomio.course[':courseId'].lesson[':lessonId']['video-questions'].$get({
          param: { courseId, lessonId }
        }),
      logContext: 'fetching lesson video questions',
      onSuccess: (response) => {
        if (this.learnerLessonId !== lessonId) return;

        this.learnerQuestions = response.data;
      }
    });
  }

  /** Loads the editor view once per lesson; pass `force` to refetch. */
  loadManaged(courseId: string, lessonId: string, force = false): Promise<void> {
    if (!force && this.managedLessonId === lessonId && this.#managedRequest) return this.#managedRequest;

    this.managedLessonId = lessonId;
    this.#managedRequest = this.#fetchManaged(courseId, lessonId);

    return this.#managedRequest;
  }

  async #fetchManaged(courseId: string, lessonId: string) {
    await this.execute<ManageLessonVideoQuestionsRequest>({
      requestFn: () =>
        classroomio.course[':courseId'].lesson[':lessonId']['video-questions'].manage.$get({
          param: { courseId, lessonId }
        }),
      logContext: 'fetching managed lesson video questions',
      onSuccess: (response) => {
        if (this.managedLessonId !== lessonId) return;

        this.managedQuestions = response.data;
      }
    });
  }

  /**
   * Replaces every question of one video. Inputs must already pass `ZLessonVideoQuestionsReplace`.
   * @returns true when saved.
   */
  async saveForAsset(
    courseId: string,
    lessonId: string,
    assetId: string,
    questions: TLessonVideoQuestionInput[]
  ): Promise<boolean> {
    let saved = false;

    await this.execute<ReplaceLessonVideoQuestionsRequest>({
      requestFn: () =>
        classroomio.course[':courseId'].lesson[':lessonId']['video-questions'][':assetId'].$put({
          param: { courseId, lessonId, assetId },
          json: { questions }
        }),
      logContext: 'saving lesson video questions',
      onSuccess: (response) => {
        saved = true;
        if (this.managedLessonId !== lessonId) return;

        const otherAssets = this.managedQuestions.filter((question) => question.assetId !== assetId);
        this.managedQuestions = [...otherAssets, ...response.data];
      },
      onError: (result) => {
        const isTimeError = typeof result === 'object' && 'field' in result && result.field === 'atSeconds';
        const errorKey = isTimeError
          ? 'course.navItem.lessons.video_questions.errors.time_past_end'
          : 'course.navItem.lessons.video_questions.save_error';
        snackbar.error(errorKey);
      }
    });

    return saved;
  }

  /** Submits a learner answer; on a correct answer the question is marked passed locally. */
  async answer(
    courseId: string,
    lessonId: string,
    questionId: string,
    optionIds: string[]
  ): Promise<VideoQuestionAnswerResult | null> {
    const response = await this.execute<AnswerLessonVideoQuestionRequest>({
      requestFn: () =>
        classroomio.course[':courseId'].lesson[':lessonId']['video-questions'][':questionId'].answer.$post({
          param: { courseId, lessonId, questionId },
          json: { optionIds }
        }),
      logContext: 'answering lesson video question',
      onError: () => {
        snackbar.error('course.navItem.lessons.video_questions.answer_error');
      }
    });

    if (!response || !('data' in response)) return null;

    if (response.data.correct) {
      this.learnerQuestions = this.learnerQuestions.map((question) =>
        question.id === questionId ? { ...question, passed: true } : question
      );
    }

    return response.data;
  }
}

export const lessonVideoQuestionApi = /* @__PURE__ */ new LessonVideoQuestionApi();
