import type { DbOrTxClient } from '@cio/db/drizzle';
import { getCourseById } from '@cio/db/queries/course/course';
import { getCourseContentItems } from '@cio/db/queries/course/content';
import {
  clearUnlimitedLiveTrainingWaiters,
  getEligibleLiveTrainingWaiters,
  getWaitlistAllocationSession,
  writeLiveTrainingRsvp
} from '@cio/db/queries/course/live-training-rsvp';
import { ContentType, ROLE } from '@cio/utils/constants';
import { AppError } from '@cio/utils/errors';
import { assertStudentCanAccessContent } from './progression';

async function canAccessWaitlistedLesson(courseId: string, lessonId: string, profileId: string, client: DbOrTxClient) {
  const [course] = await getCourseById(courseId, client);
  if (!course?.isPublished) return false;

  const contentRows = await getCourseContentItems(courseId, profileId, client);
  try {
    await assertStudentCanAccessContent({
      courseId,
      profileId,
      roleId: ROLE.STUDENT,
      contentId: lessonId,
      type: ContentType.Lesson,
      progressionMode: course.metadata?.progressionMode ?? 'free',
      contentRows,
      isContentGroupingEnabled: true,
      client
    });
    return true;
  } catch (error) {
    if (error instanceof AppError && (error.statusCode === 403 || error.statusCode === 404)) return false;

    throw error;
  }
}

/** Reconciles eligible waiters within a transaction that already holds the lesson row lock. */
export async function allocateLiveTrainingWaitlist(lessonId: string, client: DbOrTxClient) {
  const session = await getWaitlistAllocationSession(lessonId, client);
  if (!session?.counts || session.counts.waiting === 0) {
    await clearUnlimitedLiveTrainingWaiters(lessonId, client);
    return;
  }

  if (session.capacity !== null && session.counts.attending >= session.capacity) return;

  const waiters = await getEligibleLiveTrainingWaiters(lessonId, client);
  for (const waiter of waiters) {
    const current = await getWaitlistAllocationSession(lessonId, client);
    if (!current?.counts || current.revision !== session.revision || current.startsAt !== session.startsAt) break;
    if (current.capacity !== null && current.counts.attending >= current.capacity) break;

    if (!(await canAccessWaitlistedLesson(current.courseId, lessonId, waiter.profileId, client))) continue;

    const written = await writeLiveTrainingRsvp(
      lessonId,
      waiter.employeeId,
      { startsAt: current.startsAt, revision: current.revision, response: 'attending' },
      client
    );
    if (!written) break;
  }

  if (session.capacity === null) await clearUnlimitedLiveTrainingWaiters(lessonId, client);
}
