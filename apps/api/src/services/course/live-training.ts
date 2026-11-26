import { listOrganizationLiveTraining } from '@cio/db/queries/course/session';
import { getEmployeeAccess } from '@cio/db/queries/organization';
import { DEFAULT_SESSION_DURATION_MINUTES } from '@cio/utils/functions/live-session';
import type { TLiveTrainingMode } from '@cio/utils/validation/organization';
import { AppError, ErrorCodes } from '@api/utils/errors';

const UPCOMING_WINDOW_DAYS = 30;
const RECENT_WINDOW_DAYS = 7;
const DAY_MS = 24 * 60 * 60_000;

export async function getOrganizationLiveTraining(
  orgId: string,
  actorId: string,
  mode: TLiveTrainingMode = 'upcoming',
  now = new Date()
) {
  const access = await getEmployeeAccess(orgId, actorId);
  if (!access?.canManageCourses) throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);

  const boundaryOffset = mode === 'recently-ended' ? -RECENT_WINDOW_DAYS : UPCOMING_WINDOW_DAYS;
  const boundary = new Date(now.getTime() + boundaryOffset * DAY_MS);
  const rows = await listOrganizationLiveTraining(orgId, actorId, now, boundary, mode);

  return rows.map(({ lessonAt, sessionDurationMinutes, ...session }) => {
    const startsAt = new Date(lessonAt!.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00'));
    const effectiveDuration = sessionDurationMinutes ?? DEFAULT_SESSION_DURATION_MINUTES;
    const endsAt = new Date(startsAt.getTime() + effectiveDuration * 60_000);

    return {
      ...session,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      sessionDurationMinutes
    };
  });
}
