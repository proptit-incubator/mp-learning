import { and, eq, sql } from 'drizzle-orm';
import type { DbOrTxClient } from '@db/drizzle';
import * as schema from '@db/schema';
import { ROLE } from '@cio/utils/constants';
import { DEFAULT_SESSION_DURATION_MINUTES } from '@cio/utils/functions/live-session';
import type { TLiveTrainingRsvpResponse } from '@cio/utils/validation/course';
import { learnerAccessSql } from './enrollment';

export async function getAgendaSessionCandidates(
  organizationId: string,
  profileId: string,
  now: Date,
  until: Date,
  limit: number,
  client: DbOrTxClient
) {
  const { course, lesson, group } = schema;
  const duration = sql<number>`coalesce(${lesson.sessionDurationMinutes}, ${DEFAULT_SESSION_DURATION_MINUTES})`;
  const response = sql<TLiveTrainingRsvpResponse | null>`case when ${lesson.lessonAt} > ${now.toISOString()}::timestamptz then (
    select r.response from live_training_rsvp r
    join employee e on e.id = r.employee_id and e.organization_id = ${organizationId} and e.status = 'ACTIVE'
    join organizationmember om on om.id = e.member_id and om.organization_id = e.organization_id
      and om.profile_id = ${profileId} and om.status = 'ACTIVE'
    join course_enrollment ce on ce.employee_id = e.id and ce.course_id = ${course.id} and ce.status = 'ACTIVE'
    where r.lesson_id = ${lesson.id} and r.revision = ${lesson.sessionRevision} and r.starts_at = ${lesson.lessonAt}
    limit 1
  ) else null end`;

  return client
    .select({
      courseId: course.id,
      courseTitle: course.title,
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      lessonAt: sql<string>`to_char(${lesson.lessonAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`,
      sessionDurationMinutes: duration,
      response
    })
    .from(lesson)
    .innerJoin(course, eq(course.id, lesson.courseId))
    .innerJoin(group, eq(group.id, course.groupId))
    .where(
      and(
        eq(group.organizationId, organizationId),
        eq(course.status, 'ACTIVE'),
        eq(course.isPublished, true),
        eq(course.isTemplate, false),
        sql`coalesce(${lesson.isUnlocked}, true)`,
        sql`length(trim(${lesson.callUrl})) > 0`,
        sql`isfinite(${lesson.lessonAt}) and ${duration} > 0`,
        sql`${lesson.lessonAt} < ${until.toISOString()}::timestamptz`,
        sql`${lesson.lessonAt} + make_interval(mins => ${duration}::int) > ${now.toISOString()}::timestamptz`,
        learnerAccessSql(sql`${course.id}`, profileId),
        sql`exists (select 1 from organizationmember om
          where om.organization_id = ${organizationId} and om.profile_id = ${profileId} and om.status = 'ACTIVE')`,
        sql`exists (select 1 from groupmember gm
          where gm.group_id = ${group.id} and gm.profile_id = ${profileId} and gm.role_id = ${ROLE.STUDENT})`
      )
    )
    .orderBy(lesson.lessonAt, lesson.id)
    .limit(limit);
}
