import { db } from '@cio/db/drizzle';
import { getAgendaSessionCandidates } from '@cio/db/queries/course/agenda-sessions';
import { getEnrolledStudentAccessibleLessonIds } from './access';

const AGENDA_SESSION_LIMIT = 60;
const AGENDA_SESSION_DAYS = 14;
const VIETNAM_OFFSET_MS = 7 * 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;

export async function listAgendaSessions(organizationId: string, profileId: string, now = new Date()) {
  const vietnamDay = Math.floor((now.getTime() + VIETNAM_OFFSET_MS) / DAY_MS);
  const until = new Date((vietnamDay + AGENDA_SESSION_DAYS) * DAY_MS - VIETNAM_OFFSET_MS);

  return db.transaction(async (client) => {
    const candidates = await getAgendaSessionCandidates(
      organizationId,
      profileId,
      now,
      until,
      AGENDA_SESSION_LIMIT + 1,
      client
    );
    const accessibleByCourse = new Map<string, Set<string>>();
    const items = [];
    for (const candidate of candidates.slice(0, AGENDA_SESSION_LIMIT)) {
      let accessible = accessibleByCourse.get(candidate.courseId);
      if (!accessible) {
        accessible = await getEnrolledStudentAccessibleLessonIds(candidate.courseId, profileId, client);
        accessibleByCourse.set(candidate.courseId, accessible);
      }
      if (accessible.has(candidate.lessonId)) items.push(candidate);
    }

    return { items, limit: AGENDA_SESSION_LIMIT, truncated: candidates.length > AGENDA_SESSION_LIMIT };
  }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
}
