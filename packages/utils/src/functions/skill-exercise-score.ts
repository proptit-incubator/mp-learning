import type {
  TSkillExerciseAnswers,
  TSkillExerciseFeedback,
  TSkillExerciseQuestion
} from '../validation/skills/exercise';

export interface SkillExerciseScore {
  /** Percent of all points earned, 0–100. */
  score: number;
  passed: boolean;
}

/**
 * Share of a SINGLE or MULTIPLE question's points earned: 1 when the chosen options are exactly the correct ones,
 * otherwise 0. Partly correct MULTIPLE answers earn nothing.
 */
export function scoreChoiceAnswer(
  question: Pick<TSkillExerciseQuestion, 'correctOptionIds'>,
  answer: TSkillExerciseAnswers[string] | undefined
): number {
  const chosen = new Set(Array.isArray(answer) ? answer : []);
  const correct = new Set(question.correctOptionIds);
  if (!correct.size || chosen.size !== correct.size) return 0;

  return [...correct].every((optionId) => chosen.has(optionId)) ? 1 : 0;
}

/** Feedback for every SINGLE and MULTIPLE question; ESSAY questions are left out. */
export function gradeChoiceQuestions(
  questions: TSkillExerciseQuestion[],
  answers: TSkillExerciseAnswers
): TSkillExerciseFeedback {
  const feedback: TSkillExerciseFeedback = {};

  for (const question of questions) {
    if (question.type === 'ESSAY') continue;

    feedback[question.id] = { score: scoreChoiceAnswer(question, answers[question.id]), comment: '' };
  }

  return feedback;
}

/**
 * The exercise score as the points-weighted percent of every question's feedback score, rounded to a whole percent.
 * A question without feedback earns nothing. Passed when the score reaches `passPercent`.
 */
export function scoreSkillExercise(
  questions: Pick<TSkillExerciseQuestion, 'id' | 'points'>[],
  feedback: TSkillExerciseFeedback,
  passPercent: number
): SkillExerciseScore {
  const totalPoints = questions.reduce((sum, question) => sum + question.points, 0);
  if (totalPoints === 0) return { score: 0, passed: false };

  const earnedPoints = questions.reduce((sum, question) => {
    const share = Math.min(1, Math.max(0, feedback[question.id]?.score ?? 0));

    return sum + share * question.points;
  }, 0);
  const score = Math.round((earnedPoints / totalPoints) * 100);

  return { score, passed: score >= passPercent };
}
