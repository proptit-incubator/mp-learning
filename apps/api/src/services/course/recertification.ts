import { db, type DbOrTxClient } from '@cio/db/drizzle';
import { updateEnrollmentDueDate } from '@cio/db/queries/course/enrollment';
import {
  getLatestRecertificationCycle,
  getLearnerRecertificationEnrollment,
  type LearnerRecertificationEnrollment
} from '@cio/db/queries/course/recertification';
import { reopenExpiredCompletionCycle } from '@cio/db/queries/course/reset-progress';
import { AppError, ErrorCodes } from '@api/utils/errors';

export type CourseRecertification =
  | { status: 'not_due'; expiredAt: null }
  | { status: 'ready_to_start' | 'in_progress'; expiredAt: string };

const RECERTIFICATION_GRACE_MS = 30 * 24 * 60 * 60 * 1000;

async function requireRecertificationEnrollment(
  courseId: string,
  profileId: string,
  client: DbOrTxClient,
  lock?: 'course' | 'learner'
) {
  const enrollment = await getLearnerRecertificationEnrollment(courseId, profileId, client, lock);
  if (!enrollment) throw new AppError('Course not found', ErrorCodes.COURSE_NOT_FOUND, 404);

  return enrollment;
}

async function getRecertificationState(
  courseId: string,
  profileId: string,
  enrollment: LearnerRecertificationEnrollment,
  client: DbOrTxClient
): Promise<CourseRecertification> {
  if (!enrollment.recertificationMonths) return { status: 'not_due', expiredAt: null };

  const cycle = await getLatestRecertificationCycle(courseId, profileId, client);
  if (!cycle?.expiredAt || cycle.groupMemberId !== enrollment.groupMemberId) {
    return { status: 'not_due', expiredAt: null };
  }

  return {
    status: cycle.reopened ? 'in_progress' : 'ready_to_start',
    expiredAt: new Date(cycle.expiredAt).toISOString()
  };
}

export async function getCourseRecertification(courseId: string, profileId: string): Promise<CourseRecertification> {
  const enrollment = await requireRecertificationEnrollment(courseId, profileId, db);
  return getRecertificationState(courseId, profileId, enrollment, db);
}

export async function startCourseRecertification(courseId: string, profileId: string): Promise<CourseRecertification> {
  return db.transaction(async (transaction) => {
    await requireRecertificationEnrollment(courseId, profileId, transaction, 'course');
    await getLatestRecertificationCycle(courseId, profileId, transaction, true);
    const enrollment = await requireRecertificationEnrollment(courseId, profileId, transaction, 'learner');
    const state = await getRecertificationState(courseId, profileId, enrollment, transaction);
    if (state.status === 'in_progress') return state;
    if (state.status === 'not_due') throw new AppError('Course recertification is not due', ErrorCodes.CONFLICT, 409);

    const reopened = await reopenExpiredCompletionCycle(transaction, {
      courseId,
      profileId,
      groupMemberId: enrollment.groupMemberId
    });
    if (reopened === null) throw new AppError('Course recertification changed', ErrorCodes.CONFLICT, 409);

    if (enrollment.kind === 'ASSIGNED') {
      const graceStart = Math.max(Date.now(), Date.parse(state.expiredAt));
      const dueDate = new Date(graceStart + RECERTIFICATION_GRACE_MS).toISOString();
      const updated = await updateEnrollmentDueDate(enrollment.enrollmentId, dueDate, transaction);
      if (!updated) throw new AppError('Course enrollment changed', ErrorCodes.CONFLICT, 409);
    }

    return { status: 'in_progress', expiredAt: state.expiredAt };
  });
}
