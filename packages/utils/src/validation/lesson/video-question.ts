import * as z from 'zod';

export const LESSON_VIDEO_QUESTION_MAX_PER_VIDEO = 20;
export const LESSON_VIDEO_QUESTION_MAX_OPTIONS = 6;

export const ZLessonVideoQuestionOption = z.object({
  id: z.string().min(1).max(64),
  label: z.string().trim().min(1).max(500),
  isCorrect: z.boolean()
});
export type TLessonVideoQuestionOption = z.infer<typeof ZLessonVideoQuestionOption>;

export const ZLessonVideoQuestionInput = z.object({
  id: z.string().uuid().optional(),
  atSeconds: z.number().int().min(0),
  prompt: z.string().trim().min(1).max(1000),
  options: z
    .array(ZLessonVideoQuestionOption)
    .min(2)
    .max(LESSON_VIDEO_QUESTION_MAX_OPTIONS)
    .refine((options) => options.some((option) => option.isCorrect), { message: 'At least one correct option' })
    .refine((options) => new Set(options.map((option) => option.id)).size === options.length, {
      message: 'Option ids must be unique'
    }),
  explanation: z.string().trim().max(2000).default('')
});
export type TLessonVideoQuestionInput = z.infer<typeof ZLessonVideoQuestionInput>;

export const ZLessonVideoQuestionsParam = z.object({
  courseId: z.string().min(1),
  lessonId: z.string().min(1),
  assetId: z.string().min(1)
});

export const ZLessonVideoQuestionsReplace = z.object({
  questions: z.array(ZLessonVideoQuestionInput).max(LESSON_VIDEO_QUESTION_MAX_PER_VIDEO)
});
export type TLessonVideoQuestionsReplace = z.infer<typeof ZLessonVideoQuestionsReplace>;

export const ZLessonVideoQuestionAnswerParam = z.object({
  courseId: z.string().min(1),
  lessonId: z.string().min(1),
  questionId: z.string().uuid()
});

export const ZLessonVideoQuestionAnswer = z.object({
  optionIds: z.array(z.string().min(1).max(64)).min(1).max(LESSON_VIDEO_QUESTION_MAX_OPTIONS)
});
export type TLessonVideoQuestionAnswer = z.infer<typeof ZLessonVideoQuestionAnswer>;
