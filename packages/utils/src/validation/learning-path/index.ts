import * as z from 'zod';

const ZPathCourse = z.strictObject({
  courseId: z.uuid().toLowerCase(),
  required: z.boolean().default(true)
});

const ZPathCourses = z
  .array(ZPathCourse)
  .min(1)
  .max(50)
  .superRefine((courses, context) => {
    const courseIds = new Set<string>();

    for (const [index, course] of courses.entries()) {
      if (courseIds.has(course.courseId)) {
        context.addIssue({ code: 'custom', message: 'duplicate_course', path: [index, 'courseId'] });
      }

      courseIds.add(course.courseId);
    }

    if (!courses.some((course) => course.required)) {
      context.addIssue({ code: 'custom', message: 'required_course_missing' });
    }
  });

export const ZLearningPathCreate = z.strictObject({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).default(''),
  sequential: z.boolean().default(true),
  practiceScenarioId: z.uuid().toLowerCase().nullable().optional(),
  basedOnPathId: z.uuid().toLowerCase().optional(),
  courses: ZPathCourses
});

export const ZLearningPathAssignment = z.strictObject({
  employeeIds: z
    .array(z.uuid().toLowerCase())
    .min(1)
    .max(500)
    .transform((employeeIds) => [...new Set(employeeIds)]),
  dueDate: z.iso.datetime({ offset: true }).nullable().default(null)
});

export const ZLearningPathCourseSearch = z.object({ search: z.string().trim().max(120).default('') });

export const ZLearningPathRoleTargets = z.object({
  roleId: z.uuid().toLowerCase(),
  page: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(1000)).optional()
});

export const ZLearningPathProgressQuery = z.object({
  page: z.string().regex(/^\d+$/).default('1').transform(Number).pipe(z.number().int().min(1).max(1000)),
  team: z.literal('1').optional(),
  employeeId: z.uuid().optional(),
  search: z.string().trim().max(100).optional(),
  status: z.enum(['active', 'completed', 'overdue', 'renewing', 'dueSoon']).optional(),
  qa: z.enum(['call_review', 'signoff']).optional()
});

export const ZLearningPathParam = z.object({ pathId: z.uuid() });
export const ZLearningPathCourseDetailsParam = ZLearningPathParam.extend({ employeeId: z.uuid() });
export const ZLearningPathCourseDetailsQuery = ZLearningPathProgressQuery.pick({ team: true });

export type TLearningPathCreate = z.infer<typeof ZLearningPathCreate>;
export type TLearningPathAssignment = z.infer<typeof ZLearningPathAssignment>;

export const ZLearningPathQaParam = ZLearningPathParam.extend({ employeeId: z.uuid() });
export const ZLearningPathDeadlineParam = ZLearningPathParam.extend({ employeeId: z.uuid() });
export const ZLearningPathDeadlineChange = z.strictObject({
  expectedRevision: z.number().int().min(0),
  expectedDueDate: z.iso.datetime({ offset: true }).nullable(),
  dueDate: z.iso.datetime({ offset: true }).nullable(),
  reason: z.string().trim().min(1).max(300)
});
export type TLearningPathDeadlineChange = z.infer<typeof ZLearningPathDeadlineChange>;
export const ZLearningPathQaDecision = z.strictObject({
  callId: z.uuid(),
  callReviewedAt: z.iso.datetime({ offset: true }),
  decision: z.enum(['approved', 'retry']),
  note: z.string().trim().min(1).max(1000)
});
export type TLearningPathQaDecision = z.infer<typeof ZLearningPathQaDecision>;

export const ZLearningPathRoleRule = z.strictObject({
  roleId: z.uuid().toLowerCase(),
  enabled: z.boolean(),
  dueDays: z.number().int().min(1).max(365).nullable()
});
export type TLearningPathRoleRule = z.infer<typeof ZLearningPathRoleRule>;

export const ZLearningPathLifecycle = z.strictObject({ archived: z.boolean() });
export const ZLearningPathReminderConfig = z.strictObject({ enabled: z.boolean() });

export const ZLearningPathEvaluationPhase = z.enum(['after_learning', 'on_the_job']);
const evaluationCycle = z.string().regex(/^[a-f0-9]{32}$/);
export const ZLearningPathEvaluationInput = z.union([
  z.strictObject({
    phase: ZLearningPathEvaluationPhase,
    score: z.number().int().min(1).max(5),
    cycle: evaluationCycle
  }),
  z.strictObject({
    phase: z.literal('on_the_job'),
    noOpportunity: z.literal(true),
    cycle: evaluationCycle
  })
]);
export const ZLearningPathEvaluationConfig = z.strictObject({ enabled: z.boolean() });
export type TLearningPathEvaluationInput = z.infer<typeof ZLearningPathEvaluationInput>;
