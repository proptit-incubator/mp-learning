import * as z from 'zod';

export const ZAttendanceUpsert = z.object({
  courseId: z.string().min(1),
  lessonId: z.string().min(1),
  studentId: z.string().min(1),
  isPresent: z.boolean()
});
export type TAttendanceUpsert = z.infer<typeof ZAttendanceUpsert>;

export const ATTENDANCE_SELECTION_LIMIT = 10;

export const ZAttendancePresentSelection = z
  .object({
    lessonId: z.uuid().toLowerCase(),
    studentIds: z.array(z.uuid().toLowerCase()).min(1).max(ATTENDANCE_SELECTION_LIMIT)
  })
  .strict()
  .refine(({ studentIds }) => new Set(studentIds).size === studentIds.length, { path: ['studentIds'] });
export type TAttendancePresentSelection = z.infer<typeof ZAttendancePresentSelection>;

export const ZAttendanceListQuery = z.object({
  courseId: z.string().min(1),
  lessonId: z.string().optional()
});
export type TAttendanceListQuery = z.infer<typeof ZAttendanceListQuery>;
