import { QUESTION_TYPE_IDS, redactAnswerKey } from '@cio/question-types';
import { canAccessCourseSubmissions, getGroupMemberIdByCourseAndProfile } from '@cio/db/queries/group';
import { isExerciseCompletedForMember } from '@cio/db/queries/course/progression';
import { getExerciseById } from '@cio/db/queries/exercise';
import { countSubmissionAttempts } from '@cio/db/queries/submission';
import type { ExerciseAnswerVisibility } from '@cio/utils/validation/exercise';

type AnswerRevealRules = {
  answerVisibility: ExerciseAnswerVisibility;
  allowMultipleAttempts: boolean;
  maxAttempts: number | null;
  completionPolicy: string;
  isComplete: boolean;
};

type QuestionLike = {
  id: number | string;
  questionTypeId?: number;
  settings?: Record<string, unknown>;
  options?: Array<{ isCorrect?: boolean | null }>;
};

type ExerciseLike = AnswerRevealRules & {
  id: string;
  shuffleAnswerChoices?: boolean;
  questions?: QuestionLike[];
  sections?: Array<{ questions: QuestionLike[] }>;
};

/** Whether a learner who has submitted `attemptsUsed` times may now see the correct answers. */
export function canRevealAnswers(rules: AnswerRevealRules, attemptsUsed: number): boolean {
  if (attemptsUsed === 0 || rules.answerVisibility === 'never') return false;
  if (rules.answerVisibility === 'after_submit') return true;

  const hasUnlimitedAttempts = rules.allowMultipleAttempts && rules.maxAttempts === null;
  const attemptsExhausted =
    !rules.allowMultipleAttempts || (rules.maxAttempts !== null && attemptsUsed >= rules.maxAttempts);
  const completionCountsAsDone = rules.completionPolicy === 'passed' || hasUnlimitedAttempts;

  return attemptsExhausted || (rules.isComplete && completionCountsAsDone);
}

/** The same visibility policy applies to answer keys and per-question scores. */
export async function canRevealAnswersForMember(exerciseId: string, groupMemberId: string): Promise<boolean> {
  const exercise = await getExerciseById(exerciseId);
  if (!exercise || exercise.answerVisibility === 'never') return false;

  const [attemptsUsed, isComplete] = await Promise.all([
    countSubmissionAttempts(exerciseId, groupMemberId),
    exercise.answerVisibility === 'after_completion'
      ? isExerciseCompletedForMember(exerciseId, groupMemberId)
      : Promise.resolve(false)
  ]);
  return canRevealAnswers({ ...exercise, isComplete }, attemptsUsed);
}

export function redactSubmissionAnswerPoints<T extends { answers?: ReadonlyArray<{ point: number | null }> | null }>(
  submission: T
): T {
  if (!submission.answers) return submission;

  return { ...submission, answers: submission.answers.map((answer) => ({ ...answer, point: null })) };
}

function remainingAttempts(rules: AnswerRevealRules, attemptsUsed: number): number | null {
  const limit = rules.allowMultipleAttempts ? rules.maxAttempts : 1;
  return limit === null ? null : Math.max(0, limit - attemptsUsed);
}

function shuffleChoiceOptions<Q extends QuestionLike>(question: Q, profileId: string, exerciseId: string): Q {
  const isChoice =
    question.questionTypeId === QUESTION_TYPE_IDS.RADIO || question.questionTypeId === QUESTION_TYPE_IDS.CHECKBOX;
  const isBooleanRadio =
    question.questionTypeId === QUESTION_TYPE_IDS.RADIO && typeof question.settings?.correctValue === 'boolean';
  if (!isChoice || isBooleanRadio || !question.options || question.options.length < 2) return question;

  const key = `${profileId}:${exerciseId}:${question.id}`;
  let state = 2166136261;
  for (let index = 0; index < key.length; index++) {
    state = Math.imul(state ^ key.charCodeAt(index), 16777619);
  }
  state = state || 1;

  const options = [...question.options];
  for (let index = options.length - 1; index > 0; index--) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    const swapIndex = (state >>> 0) % (index + 1);
    [options[index], options[swapIndex]] = [options[swapIndex]!, options[index]!];
  }

  return { ...question, options };
}

/**
 * Prepares an exercise for `profileId`. Course team members and graders get it unchanged; learners get their attempt
 * count and, until the exercise's answer visibility allows it, questions without their answer keys.
 */
export async function prepareExerciseForViewer<E extends ExerciseLike>(
  exercise: E,
  courseId: string,
  profileId: string
) {
  const isStaff = await canAccessCourseSubmissions(courseId, profileId);
  if (isStaff) return { ...exercise, attemptsUsed: 0, attemptsRemaining: null, answersRevealed: true };

  const groupMemberId = await getGroupMemberIdByCourseAndProfile(courseId, profileId);
  const attemptsUsed = groupMemberId ? await countSubmissionAttempts(exercise.id, groupMemberId) : 0;
  const answersRevealed = canRevealAnswers(exercise, attemptsUsed);
  const attemptsRemaining = remainingAttempts(exercise, attemptsUsed);
  if (answersRevealed && !exercise.shuffleAnswerChoices) {
    return { ...exercise, attemptsUsed, attemptsRemaining, answersRevealed };
  }

  const preparedQuestions = new Map<QuestionLike['id'], QuestionLike>();
  function prepareQuestion(question: QuestionLike): QuestionLike {
    const existing = preparedQuestions.get(question.id);
    if (existing) return existing;

    const ordered = exercise.shuffleAnswerChoices ? shuffleChoiceOptions(question, profileId, exercise.id) : question;
    const prepared = answersRevealed ? ordered : redactAnswerKey(ordered);
    preparedQuestions.set(question.id, prepared);
    return prepared;
  }

  const questions = exercise.questions?.map(prepareQuestion);
  const sections = exercise.sections?.map((section) => ({
    ...section,
    questions: section.questions.map(prepareQuestion)
  }));

  return { ...exercise, questions, sections, attemptsUsed, attemptsRemaining, answersRevealed };
}
