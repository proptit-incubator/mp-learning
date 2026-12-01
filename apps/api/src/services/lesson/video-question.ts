import type { DbOrTxClient } from '@cio/db/drizzle';
import type { TLessonVideoQuestion } from '@cio/db/types';
import {
  createLessonVideoQuestions,
  deleteLessonVideoQuestionsByLessonId,
  getLessonById,
  getLessonVideoQuestionById,
  listLessonVideoQuestionResponses,
  listLessonVideoQuestions,
  listLessonVideoQuestionsByLessonIds,
  recordLessonVideoQuestionAttempt,
  replaceLessonVideoQuestionsForAsset
} from '@cio/db/queries/lesson';
import type { TLessonVideoQuestionInput } from '@cio/utils/validation/lesson';
import { AppError, ErrorCodes } from '@api/utils/errors';

export type LearnerLessonVideoQuestion = {
  id: string;
  assetId: string;
  atSeconds: number;
  prompt: string;
  options: { id: string; label: string }[];
  multiple: boolean;
  passed: boolean;
};

export type LessonVideoQuestionAnswerResult = {
  correct: boolean;
  explanation: string;
};

export function toLearnerVideoQuestion(question: TLessonVideoQuestion, passed: boolean): LearnerLessonVideoQuestion {
  const correctCount = question.options.filter((option) => option.isCorrect).length;
  const options = question.options.map((option) => ({ id: option.id, label: option.label }));

  return {
    id: question.id,
    assetId: question.assetId,
    atSeconds: question.atSeconds,
    prompt: question.prompt,
    options,
    multiple: correctCount > 1,
    passed
  };
}

/**
 * True when `selectedOptionIds` is exactly the set of correct options of `question` (order and duplicates ignored).
 */
export function isCorrectVideoQuestionAnswer(question: TLessonVideoQuestion, selectedOptionIds: string[]): boolean {
  const correctIds = new Set(question.options.filter((option) => option.isCorrect).map((option) => option.id));
  const selectedIds = new Set(selectedOptionIds);
  if (correctIds.size !== selectedIds.size) return false;

  return [...selectedIds].every((optionId) => correctIds.has(optionId));
}

export async function listLearnerLessonVideoQuestions(
  lessonId: string,
  profileId: string
): Promise<LearnerLessonVideoQuestion[]> {
  const questions = await listLessonVideoQuestions(lessonId);
  const questionIds = questions.map((question) => question.id);
  const responses = await listLessonVideoQuestionResponses(profileId, questionIds);
  const passedIds = new Set(responses.filter((response) => response.passedAt).map((response) => response.questionId));

  return questions.map((question) => toLearnerVideoQuestion(question, passedIds.has(question.id)));
}

/**
 * Replaces every question of one video of the lesson. Throws when the video is not on the lesson or a question
 * sits past the video's known duration.
 */
export async function replaceLessonVideoQuestionsService(
  lessonId: string,
  assetId: string,
  questions: TLessonVideoQuestionInput[]
): Promise<TLessonVideoQuestion[]> {
  const lesson = await getLessonById(lessonId);
  if (!lesson) {
    throw new AppError('Lesson not found', ErrorCodes.LESSON_NOT_FOUND, 404);
  }

  const video = (lesson.videos ?? []).find((lessonVideo) => lessonVideo.assetId === assetId);
  if (!video) {
    throw new AppError('Video not found on this lesson', ErrorCodes.NOT_FOUND, 404);
  }

  const durationSeconds = video.metadata?.duration;
  if (typeof durationSeconds === 'number' && durationSeconds > 0) {
    const outOfRange = questions.some((question) => question.atSeconds > durationSeconds);
    if (outOfRange) {
      throw new AppError('Question time is past the end of the video', ErrorCodes.VALIDATION_ERROR, 400, 'atSeconds');
    }
  }

  return replaceLessonVideoQuestionsForAsset(lessonId, assetId, questions);
}

export async function answerLessonVideoQuestionService(
  lessonId: string,
  questionId: string,
  profileId: string,
  optionIds: string[]
): Promise<LessonVideoQuestionAnswerResult> {
  const question = await getLessonVideoQuestionById(questionId);
  if (!question || question.lessonId !== lessonId) {
    throw new AppError('Question not found', ErrorCodes.NOT_FOUND, 404);
  }

  const correct = isCorrectVideoQuestionAnswer(question, optionIds);
  await recordLessonVideoQuestionAttempt(questionId, profileId, correct);

  return { correct, explanation: correct ? question.explanation : '' };
}

/**
 * Copies the video questions of every source lesson in `lessonIdMap` onto its copy, rewriting asset ids found in
 * `assetIdMap`. Learner responses are not copied.
 */
export async function copyLessonVideoQuestions(
  lessonIdMap: Map<string, string>,
  assetIdMap: Map<string, string>,
  dbClient: DbOrTxClient
): Promise<void> {
  const sourceQuestions = await listLessonVideoQuestionsByLessonIds([...lessonIdMap.keys()], dbClient);
  const copies = sourceQuestions.flatMap((question) => {
    const lessonId = lessonIdMap.get(question.lessonId);
    if (!lessonId) return [];

    return [
      {
        lessonId,
        assetId: assetIdMap.get(question.assetId) ?? question.assetId,
        atSeconds: question.atSeconds,
        prompt: question.prompt,
        options: question.options,
        explanation: question.explanation
      }
    ];
  });

  await createLessonVideoQuestions(copies, dbClient);
}

type LessonVideoRefs = { id: string; videos: { assetId?: string }[] | null };

/**
 * Overwrites the video questions of `target` with those of `source`, whose `videos` are positionally the source of
 * `target.videos` (asset ids may differ after a cross-org copy). Learner responses on the target are dropped.
 */
export async function replaceLessonVideoQuestionsFromSource(
  source: LessonVideoRefs,
  target: LessonVideoRefs,
  dbClient: DbOrTxClient
): Promise<void> {
  const targetVideos = target.videos ?? [];
  const assetIdMap = new Map<string, string>();
  (source.videos ?? []).forEach((video, index) => {
    const copiedAssetId = targetVideos[index]?.assetId;
    if (video.assetId && copiedAssetId) assetIdMap.set(video.assetId, copiedAssetId);
  });

  await deleteLessonVideoQuestionsByLessonId(target.id, dbClient);
  await copyLessonVideoQuestions(new Map([[source.id, target.id]]), assetIdMap, dbClient);
}
