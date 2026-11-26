import * as z from 'zod';

export const ZCourseTrainingFeedbackParam = z.object({ courseId: z.uuid() });

export const ZCourseTrainingFeedback = z.strictObject({
  usefulness: z.number().int().min(1).max(5),
  confidence: z.number().int().min(1).max(5)
});

export type TCourseTrainingFeedback = z.infer<typeof ZCourseTrainingFeedback>;

export const ZCourseApplicationFeedback = z.strictObject({
  completionId: z.uuid(),
  frequency: z.number().int().min(0).max(5)
});

export type TCourseApplicationFeedback = z.infer<typeof ZCourseApplicationFeedback>;
