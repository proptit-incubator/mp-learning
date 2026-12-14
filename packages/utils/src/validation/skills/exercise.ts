import * as z from 'zod';

export const SKILL_EXERCISE_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
export type TSkillExerciseStatus = (typeof SKILL_EXERCISE_STATUSES)[number];

export const SKILL_EXERCISE_QUESTION_TYPES = ['SINGLE', 'MULTIPLE', 'ESSAY'] as const;
export type TSkillExerciseQuestionType = (typeof SKILL_EXERCISE_QUESTION_TYPES)[number];

export const SKILL_EXERCISE_ATTEMPT_STATUSES = ['GRADING', 'GRADED', 'FAILED'] as const;
export type TSkillExerciseAttemptStatus = (typeof SKILL_EXERCISE_ATTEMPT_STATUSES)[number];

export const SKILL_EXERCISE_MAX_QUESTIONS = 30;
export const SKILL_EXERCISE_DEFAULT_PASS_PERCENT = 70;

export const ZSkillExerciseOption = z.object({
  id: z.string().min(1).max(40),
  text: z.string().trim().min(1).max(500)
});
export type TSkillExerciseOption = z.infer<typeof ZSkillExerciseOption>;

/**
 * One question. SINGLE and MULTIPLE are scored against `correctOptionIds`; ESSAY is graded by AI against `rubric`.
 */
export const ZSkillExerciseQuestion = z.object({
  id: z.string().min(1).max(40),
  type: z.enum(SKILL_EXERCISE_QUESTION_TYPES),
  prompt: z.string().trim().min(1).max(2000),
  points: z.number().int().min(1).max(100).default(1),
  options: z.array(ZSkillExerciseOption).max(10).default([]),
  correctOptionIds: z.array(z.string().min(1).max(40)).max(10).default([]),
  rubric: z.string().trim().max(2000).default('')
});
export type TSkillExerciseQuestion = z.infer<typeof ZSkillExerciseQuestion>;

/** Answers keyed by question id: chosen option ids for SINGLE/MULTIPLE, text for ESSAY. */
export const ZSkillExerciseAnswers = z.record(z.string(), z.union([z.array(z.string()), z.string().max(10000)]));
export type TSkillExerciseAnswers = z.infer<typeof ZSkillExerciseAnswers>;

/** Per-question grading result keyed by question id. `score` is the share of the question's points earned, 0–1. */
export const ZSkillExerciseQuestionFeedback = z.object({
  score: z.number().min(0).max(1),
  comment: z.string().default('')
});
export type TSkillExerciseFeedback = Record<string, z.infer<typeof ZSkillExerciseQuestionFeedback>>;

export const ZSkillExerciseParam = z.object({
  exerciseId: z.uuid()
});
export type TSkillExerciseParam = z.infer<typeof ZSkillExerciseParam>;

const ZSkillExerciseQuestions = z
  .array(ZSkillExerciseQuestion)
  .max(SKILL_EXERCISE_MAX_QUESTIONS)
  .superRefine((questions, ctx) => {
    const questionIds = new Set<string>();

    questions.forEach((question, index) => {
      if (questionIds.has(question.id)) {
        ctx.addIssue({ code: 'custom', message: 'skill_exercises.validation.duplicate_id', path: [index, 'id'] });
      }
      questionIds.add(question.id);

      if (question.type === 'ESSAY') {
        if (!question.rubric) {
          ctx.addIssue({ code: 'custom', message: 'skill_exercises.validation.rubric', path: [index, 'rubric'] });
        }

        return;
      }

      const optionIds = new Set(question.options.map((option) => option.id));
      if (question.options.length < 2 || optionIds.size !== question.options.length) {
        ctx.addIssue({ code: 'custom', message: 'skill_exercises.validation.options', path: [index, 'options'] });
      }

      const correct = new Set(question.correctOptionIds);
      const isKnown = question.correctOptionIds.every((optionId) => optionIds.has(optionId));
      const isCountValid = question.type === 'SINGLE' ? correct.size === 1 : correct.size >= 1;
      if (!isKnown || !isCountValid || correct.size !== question.correctOptionIds.length) {
        ctx.addIssue({
          code: 'custom',
          message:
            question.type === 'SINGLE' ? 'skill_exercises.validation.single' : 'skill_exercises.validation.multiple',
          path: [index, 'correctOptionIds']
        });
      }
    });
  });

const ZSkillExerciseTitle = z.string().trim().min(1).max(200);
const ZSkillExerciseDescription = z.string().trim().max(2000);
const ZSkillExerciseLevel = z.number().int().min(1).max(4);
const ZSkillExercisePassPercent = z.number().int().min(0).max(100);
const ZSkillExerciseStatus = z.enum(SKILL_EXERCISE_STATUSES);

export const ZSkillExerciseCreate = z.object({
  title: ZSkillExerciseTitle,
  description: ZSkillExerciseDescription.default(''),
  level: ZSkillExerciseLevel.default(1),
  passPercent: ZSkillExercisePassPercent.default(SKILL_EXERCISE_DEFAULT_PASS_PERCENT),
  status: ZSkillExerciseStatus.default('DRAFT'),
  questions: ZSkillExerciseQuestions.default([])
});
export type TSkillExerciseCreate = z.infer<typeof ZSkillExerciseCreate>;

export const ZSkillExerciseUpdate = z.object({
  title: ZSkillExerciseTitle.optional(),
  description: ZSkillExerciseDescription.optional(),
  level: ZSkillExerciseLevel.optional(),
  passPercent: ZSkillExercisePassPercent.optional(),
  status: ZSkillExerciseStatus.optional(),
  questions: ZSkillExerciseQuestions.optional()
});
export type TSkillExerciseUpdate = z.infer<typeof ZSkillExerciseUpdate>;

export const ZSkillExerciseAttemptCreate = z.object({
  answers: ZSkillExerciseAnswers
});
export type TSkillExerciseAttemptCreate = z.infer<typeof ZSkillExerciseAttemptCreate>;

export const SKILL_EXERCISE_DRAFT_MAX_QUESTIONS = 10;

export const ZSkillExerciseDraftRequest = z.object({
  level: ZSkillExerciseLevel,
  questionCount: z.number().int().min(1).max(SKILL_EXERCISE_DRAFT_MAX_QUESTIONS).default(5),
  focus: z.string().trim().max(500).default('')
});
export type TSkillExerciseDraftRequest = z.infer<typeof ZSkillExerciseDraftRequest>;
