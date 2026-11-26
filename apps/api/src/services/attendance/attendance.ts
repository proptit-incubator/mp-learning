import { AppError, ErrorCodes } from '@api/utils/errors';
import { assertContentRefsInCourse } from '@api/services/course/access';
import {
  getAttendanceByCourseId,
  getEligibleAttendanceStudentIds,
  isEndedLiveAttendanceLesson,
  lockAttendanceActorMembership,
  lockAttendanceLesson,
  recordUnmarkedAttendance,
  upsertAttendance
} from '@cio/db/queries/attendance';
import { db } from '@cio/db/drizzle';
import {
  getGroupMemberIdByCourseAndProfile,
  isCourseTeamMemberOrOrgAdmin,
  isUserCourseMemberOrOrgAdmin
} from '@cio/db/queries/group';
import type { TGroupAttendance, TNewGroupAttendance } from '@cio/db/types';
import type { TAttendancePresentSelection, TAttendanceUpsert } from '@cio/utils/validation/attendance';

export async function projectCourseAttendance(courseId: string, profileId: string, attendance: TGroupAttendance[]) {
  const canManageAttendance = await isCourseTeamMemberOrOrgAdmin(courseId, profileId);
  if (canManageAttendance) return { canManageAttendance, attendance };

  const isMember = await isUserCourseMemberOrOrgAdmin(courseId, profileId);
  const memberId = isMember ? await getGroupMemberIdByCourseAndProfile(courseId, profileId) : null;
  const ownAttendance = memberId ? attendance.filter((record) => record.studentId === memberId) : [];

  return { canManageAttendance, attendance: ownAttendance };
}

/**
 * Lists attendance records for a course
 * @param courseId Course ID
 * @param lessonId Optional lesson ID filter
 * @returns Array of attendance records
 */
export async function listAttendance(courseId: string, lessonId?: string): Promise<TGroupAttendance[]> {
  try {
    return await getAttendanceByCourseId(courseId, lessonId);
  } catch (error) {
    throw new AppError(
      error instanceof Error ? error.message : 'Failed to list attendance',
      ErrorCodes.INTERNAL_ERROR,
      500
    );
  }
}

/**
 * Creates or updates an attendance record of `courseId`. The body's courseId is ignored.
 * Throws 404 when the lesson or student does not belong to the course.
 */
export async function upsertAttendanceService(courseId: string, data: TAttendanceUpsert): Promise<TGroupAttendance> {
  await assertContentRefsInCourse(courseId, { lessonIds: [data.lessonId], groupMemberIds: [data.studentId] });

  try {
    const attendanceData: TNewGroupAttendance = {
      courseId,
      lessonId: data.lessonId,
      studentId: data.studentId,
      isPresent: data.isPresent
    };

    return await upsertAttendance(attendanceData);
  } catch (error) {
    throw new AppError(
      error instanceof Error ? error.message : 'Failed to upsert attendance',
      ErrorCodes.INTERNAL_ERROR,
      500
    );
  }
}

export async function recordPresentSelection(
  orgId: string,
  courseId: string,
  actorId: string,
  data: TAttendancePresentSelection
) {
  return db.transaction(async (tx) => {
    await lockAttendanceLesson(courseId, data.lessonId, tx);
    const activeMembership = await lockAttendanceActorMembership(orgId, courseId, actorId, tx);
    if (!activeMembership) throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);

    const allowed = await isCourseTeamMemberOrOrgAdmin(courseId, actorId, tx);
    if (!allowed) throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);

    const liveLesson = await isEndedLiveAttendanceLesson(orgId, courseId, data.lessonId, tx);
    if (!liveLesson) throw new AppError('Live lesson unavailable', ErrorCodes.NOT_FOUND, 404);

    const eligible = await getEligibleAttendanceStudentIds(orgId, courseId, data.studentIds, tx);
    if (eligible.size !== data.studentIds.length) {
      throw new AppError('Selected learners are unavailable', ErrorCodes.NOT_FOUND, 404);
    }

    const saved = await recordUnmarkedAttendance(courseId, data.lessonId, data.studentIds, tx);
    if (!saved) throw new AppError('Attendance has changed. Refresh the roster.', ErrorCodes.CONFLICT, 409);

    return saved;
  });
}
