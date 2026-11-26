import { ROLE } from '@cio/utils/constants';
import { sql } from 'drizzle-orm';
import { db, type DbOrTxClient } from '@db/drizzle';
import { enrollmentInForceSql, type EnrollmentKind } from './enrollment';

export type LearnerRecertificationEnrollment = {
  groupMemberId: string;
  enrollmentId: string;
  kind: EnrollmentKind;
  recertificationMonths: number | null;
};

export function learnerRecertificationEnrollmentFromSql(profileId: string) {
  return sql`
    from course c
    join "group" g on g.id = c.group_id
    join groupmember gm on gm.group_id = g.id and gm.profile_id = ${profileId} and gm.role_id = ${ROLE.STUDENT}
    join organizationmember om on om.organization_id = g.organization_id and om.profile_id = gm.profile_id
      and om.status = 'ACTIVE'
    join employee e on e.member_id = om.id and e.organization_id = g.organization_id and e.status = 'ACTIVE'
    join course_enrollment ce on ce.course_id = c.id and ce.employee_id = e.id and ${enrollmentInForceSql('ce')}
  `;
}

export const internalRecertificationCourseSql = sql`
  c.status = 'ACTIVE' and c.is_published and not c.is_template and not c.public_for_all
  and not exists (select 1 from course other where other.group_id = g.id and other.id <> c.id)
`;

export async function getLearnerRecertificationEnrollment(
  courseId: string,
  profileId: string,
  client: DbOrTxClient = db,
  lock?: 'course' | 'learner',
  organizationId?: string
) {
  const rowLock =
    lock === 'course' ? sql`for share of c` : lock === 'learner' ? sql`for share of g, gm, om, e, ce` : sql``;
  const [row] = await client.execute<LearnerRecertificationEnrollment>(sql`
    select gm.id "groupMemberId", ce.id "enrollmentId", ce.kind, c.recertification_months "recertificationMonths"
    ${learnerRecertificationEnrollmentFromSql(profileId)}
    where c.id = ${courseId} and ${internalRecertificationCourseSql}
      ${organizationId ? sql`and g.organization_id = ${organizationId}` : sql``}
    order by (ce.kind = 'ASSIGNED') desc
    limit 1
    ${rowLock}
  `);
  return row ?? null;
}

export async function getLatestRecertificationCycle(
  courseId: string,
  profileId: string,
  client: DbOrTxClient = db,
  lock = false
) {
  const [row] = await client.execute<{
    id: string;
    groupMemberId: string;
    expiredAt: string | null;
    reopened: boolean;
  }>(sql`
    select id, group_member_id "groupMemberId", case when valid_until <= now() then valid_until end "expiredAt",
      reopened_at is not null reopened
    from course_completion_record
    where course_id = ${courseId} and profile_id = ${profileId}
    order by cycle_number desc
    limit 1
    ${lock ? sql`for update` : sql``}
  `);
  return row ?? null;
}
