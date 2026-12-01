import { QUESTION_TYPE_ID_TO_KEY, QUESTION_TYPE_KEY, redactAnswerKey } from '@cio/question-types';
import { createSeededRandom, seededShuffle } from '@cio/utils/functions/seeded-shuffle';
import { canAccessCourseSubmissions, getGroupMemberIdByCourseAndProfile } from '@cio/db/queries/group';
import { countSubmissionAttempts } from '@cio/db/queries/submission';
import type { ExerciseAnswerVisibility } from '@cio/utils/validation/exercise';

type AnswerRevealRules = {
  answerVisibility: ExerciseAnswerVisibility;
  allowMultipleAttempts: boolean;
  maxAttempts: number | null;
  completionPolicy: string;
  isComplete: boolean;
};

const SHUFFLED_OPTION_TYPES = new Set<string>([QUESTION_TYPE_KEY.RADIO, QUESTION_TYPE_KEY.CHECKBOX]);

type QuestionLike = {
  id?: number | string;
  order?: number | null;
  exerciseSectionId?: string | null;
  questionTypeId?: number | null;
  settings?: Record<string, unknown>;
  options?: Array<{ isCorrect?: boolean | null }>;
};

type ExerciseLike = AnswerRevealRules & {
  id: string;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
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

function remainingAttempts(rules: AnswerRevealRules, attemptsUsed: number): number | null {
  const limit = rules.allowMultipleAttempts ? rules.maxAttempts : 1;
  return limit === null ? null : Math.max(0, limit - attemptsUsed);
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
  const questions = answersRevealed
    ? exercise.questions
    : exercise.questions?.map((question) => redactAnswerKey(question));
  const sections = answersRevealed
    ? exercise.sections
    : exercise.sections?.map((section) => ({
        ...section,
        questions: section.questions.map((question) => redactAnswerKey(question))
      }));
  const shuffled = shuffleForLearner(
    { ...exercise, questions, sections },
    `${exercise.id}:${profileId}:${attemptsUsed}`
  );

  return { ...shuffled, attemptsUsed, attemptsRemaining, answersRevealed };
}

/**
 * Applies the exercise's shuffle settings with a deterministic `seed`. Questions are shuffled within their section
 * (sections keep their order for go-to-section rules) and their `order` is rewritten to the shuffled 1-based position
 * in both `questions` and `sections[].questions`, since clients sort by `order`. Options are shuffled only for
 * single and multiple choice questions; grading keys on option ids.
 */
function shuffleForLearner<E extends ExerciseLike>(exercise: E, seed: string): E {
  if (!exercise.shuffleQuestions && !exercise.shuffleOptions) return exercise;

  const shuffledOrderById = exercise.shuffleQuestions ? buildShuffledOrder(exercise, seed) : new Map();
  const shuffleQuestion = <Q extends QuestionLike>(question: Q): Q => {
    const order = shuffledOrderById.get(String(question.id)) ?? question.order;
    const typeKey = QUESTION_TYPE_ID_TO_KEY[question.questionTypeId ?? 0];
    const shouldShuffleOptions = exercise.shuffleOptions && !!question.options && SHUFFLED_OPTION_TYPES.has(typeKey);
    const options = shouldShuffleOptions
      ? seededShuffle(question.options!, createSeededRandom(`${seed}:options:${question.id}`))
      : question.options;

    return { ...question, order, options };
  };

  return {
    ...exercise,
    questions: exercise.questions?.map(shuffleQuestion),
    sections: exercise.sections?.map((section) => ({ ...section, questions: section.questions.map(shuffleQuestion) }))
  };
}

function buildShuffledOrder(exercise: ExerciseLike, seed: string): Map<string, number> {
  const groups = new Map<string, QuestionLike[]>();
  const sourceQuestions = exercise.questions ?? exercise.sections?.flatMap((section) => section.questions) ?? [];
  for (const question of sourceQuestions) {
    const groupKey = question.exerciseSectionId ?? '';
    groups.set(groupKey, [...(groups.get(groupKey) ?? []), question]);
  }

  const shuffledOrderById = new Map<string, number>();
  for (const [groupKey, groupQuestions] of groups) {
    const authoredOrder = [...groupQuestions].sort((left, right) => (left.order ?? 0) - (right.order ?? 0));
    const shuffled = seededShuffle(authoredOrder, createSeededRandom(`${seed}:questions:${groupKey}`));
    shuffled.forEach((question, index) => shuffledOrderById.set(String(question.id), index + 1));
  }

  return shuffledOrderById;
}
