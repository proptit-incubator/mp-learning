import { db, type DbOrTxClient } from '@cio/db/drizzle';
import { allocateLiveTrainingWaitlist } from '@cio/core/services/course/live-training-waitlist';
import {
  getEligibleRsvpSession,
  getLiveTrainingRsvpRoster,
  writeLiveTrainingRsvp
} from '@cio/db/queries/course/live-training-rsvp';
import { getEmployeeAccess } from '@cio/db/queries/organization';
import { ContentType } from '@cio/utils/constants';
import type { TLiveTrainingRsvpRosterQuery, TLiveTrainingRsvpUpdate } from '@cio/utils/validation/course';
import { AppError, ErrorCodes } from '@api/utils/errors';
import { assertEnrolledStudentContentAccess } from './access';

type RsvpScope = { organizationId: string; courseId: string; lessonId: string; profileId: string };

function unavailable() {
  return new AppError('Live session RSVP is unavailable', ErrorCodes.NOT_FOUND, 404);
}

async function assertLearnerAccess({ courseId, lessonId, profileId }: RsvpScope, client?: DbOrTxClient) {
  await assertEnrolledStudentContentAccess({
    courseId,
    profileId,
    contentId: lessonId,
    type: ContentType.Lesson,
    requireStudent: true,
    client
  });
}

function learnerSession(session: NonNullable<Awaited<ReturnType<typeof getEligibleRsvpSession>>>) {
  const { startsAt, revision, response, capacity, counts } = session;
  const fullyBooked = capacity !== null && (counts?.attending ?? 0) >= capacity;
  return { startsAt, revision, response, capacity, fullyBooked };
}

export async function getLiveTrainingRsvp(scope: RsvpScope) {
  const { organizationId, courseId, lessonId, profileId } = scope;
  const session = await getEligibleRsvpSession(organizationId, courseId, lessonId, profileId);
  if (!session) throw unavailable();

  await assertLearnerAccess(scope);
  return learnerSession(session);
}

export async function getOrganizationLiveTrainingRsvpRoster(
  organizationId: string,
  actorId: string,
  query: TLiveTrainingRsvpRosterQuery
) {
  const access = await getEmployeeAccess(organizationId, actorId);
  if (!access?.canManageCourses) throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);

  const roster = await getLiveTrainingRsvpRoster(organizationId, actorId, query);
  if (!roster) throw unavailable();

  return roster;
}

export async function setLiveTrainingRsvp(scope: RsvpScope, update: TLiveTrainingRsvpUpdate) {
  const { organizationId, courseId, lessonId, profileId } = scope;
  const result = await db.transaction(async (transaction) => {
    const lockedSession = await getEligibleRsvpSession(organizationId, courseId, lessonId, profileId, transaction, true);
    if (!lockedSession) throw unavailable();

    await assertLearnerAccess(scope, transaction);
    const session = await getEligibleRsvpSession(organizationId, courseId, lessonId, profileId, transaction);
    if (!session) throw unavailable();

    const { employeeId, startsAt, revision } = session;
    if (startsAt !== update.startsAt || revision !== update.revision) {
      throw new AppError('Live session changed. Refresh and respond again.', ErrorCodes.CONFLICT, 409);
    }

    if (update.response === 'attending' || update.response === 'waiting') {
      await allocateLiveTrainingWaitlist(lessonId, transaction);
    }

    const current = await getEligibleRsvpSession(organizationId, courseId, lessonId, profileId, transaction);
    if (!current) throw unavailable();

    const state = learnerSession(current);
    if (update.response === 'attending' && state.response !== 'attending' && state.fullyBooked) {
      return { error: new AppError('Live session is fully booked. Refresh and respond again.', ErrorCodes.LIVE_TRAINING_FULL, 409) };
    }

    if (update.response === 'waiting') {
      if (state.response === 'waiting' || state.response === 'attending') return { data: state };

      if (!state.fullyBooked) {
        return {
          error: new AppError('The waitlist is only available for fully booked sessions.', ErrorCodes.LIVE_TRAINING_WAITLIST_UNAVAILABLE, 409)
        };
      }
    }

    const written = await writeLiveTrainingRsvp(lessonId, employeeId, update, transaction);
    if (!written) throw unavailable();

    if (current.response === 'attending' && update.response !== 'attending') {
      await allocateLiveTrainingWaitlist(lessonId, transaction);
    }

    const updated = await getEligibleRsvpSession(organizationId, courseId, lessonId, profileId, transaction);
    if (!updated) throw unavailable();

    return { data: learnerSession(updated) };
  });
  if (result.error) throw result.error;

  return result.data;
}
