import { db, type DbOrTxClient } from '@cio/db/drizzle';
import {
  getLatestRecertificationCycle,
  getLearnerRecertificationEnrollment
} from '@cio/db/queries/course/recertification';
import { readCourseTrainingFeedback, writeCourseTrainingFeedback } from '@cio/db/queries/course/training-feedback';
import {
  findOwnApplicationFeedbackSuggestion,
  readCourseApplicationFeedback,
  writeCourseApplicationFeedback
} from '@cio/db/queries/course/application-feedback';
import type { TCourseApplicationFeedback, TCourseTrainingFeedback } from '@cio/utils/validation/course';
import { AppError, ErrorCodes } from '@api/utils/errors';
import { assertEnrolledStudentCourseAccess } from './access';

type FeedbackScope = { organizationId: string; courseId: string; profileId: string };
type FeedbackResult = { available: boolean; rating: TCourseTrainingFeedback | null };

async function getFeedbackCompletion(scope: FeedbackScope, client: DbOrTxClient, lock = false) {
  const { organizationId, courseId, profileId } = scope;
  const initial = await getLearnerRecertificationEnrollment(
    courseId,
    profileId,
    client,
    lock ? 'course' : undefined,
    organizationId
  );
  if (!initial) throw new AppError('Course not found', ErrorCodes.COURSE_NOT_FOUND, 404);

  const observed = await getLatestRecertificationCycle(courseId, profileId, client, lock);
  const cycle = lock ? await getLatestRecertificationCycle(courseId, profileId, client) : observed;
  const enrollment = lock
    ? await getLearnerRecertificationEnrollment(courseId, profileId, client, 'learner', organizationId)
    : initial;
  if (!enrollment) throw new AppError('Course not found', ErrorCodes.COURSE_NOT_FOUND, 404);

  if (!cycle || cycle.id !== observed?.id || cycle.reopened || cycle.groupMemberId !== enrollment.groupMemberId) {
    return null;
  }

  return cycle.id;
}

export async function getTrainingFeedback(scope: FeedbackScope): Promise<FeedbackResult> {
  await assertEnrolledStudentCourseAccess(scope);
  const completionId = await getFeedbackCompletion(scope, db);
  if (!completionId) return { available: false, rating: null };

  const rating = await readCourseTrainingFeedback(completionId);
  return { available: true, rating };
}

export async function saveTrainingFeedback(
  scope: FeedbackScope,
  rating: TCourseTrainingFeedback
): Promise<FeedbackResult> {
  await assertEnrolledStudentCourseAccess(scope);
  return db.transaction(async (transaction) => {
    const completionId = await getFeedbackCompletion(scope, transaction, true);
    if (!completionId) throw new AppError('Training feedback is unavailable', ErrorCodes.CONFLICT, 409);

    const saved = await writeCourseTrainingFeedback(completionId, rating, transaction);
    if (!saved) throw new AppError('Training feedback could not be saved', ErrorCodes.CONFLICT, 409);

    return { available: true, rating: saved };
  });
}

type ApplicationFeedbackResult = { completionId: string | null; frequency: number | null };

export async function getOwnApplicationFeedbackSuggestion(organizationId: string, profileId: string) {
  return findOwnApplicationFeedbackSuggestion(organizationId, profileId);
}

export async function getApplicationFeedback(scope: FeedbackScope): Promise<ApplicationFeedbackResult> {
  await assertEnrolledStudentCourseAccess(scope);
  const completionId = await getFeedbackCompletion(scope, db);
  const feedback = completionId ? await readCourseApplicationFeedback(completionId) : null;
  return feedback ?? { completionId: null, frequency: null };
}

export async function saveApplicationFeedback(
  scope: FeedbackScope,
  feedback: TCourseApplicationFeedback
): Promise<ApplicationFeedbackResult> {
  await assertEnrolledStudentCourseAccess(scope);
  return db.transaction(async (transaction) => {
    const completionId = await getFeedbackCompletion(scope, transaction, true);
    if (!completionId || completionId !== feedback.completionId) {
      throw new AppError('Application feedback is unavailable', ErrorCodes.CONFLICT, 409);
    }

    const saved = await writeCourseApplicationFeedback(completionId, feedback.frequency, transaction);
    if (saved) return saved;

    const existing = await readCourseApplicationFeedback(completionId, transaction);
    if (existing?.frequency === feedback.frequency) return existing;

    throw new AppError('Application feedback is unavailable or already submitted', ErrorCodes.CONFLICT, 409);
  });
}
