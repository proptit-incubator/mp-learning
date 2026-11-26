import { sql, type SQL } from 'drizzle-orm';
import { db, type DbOrTxClient } from '@db/drizzle';
import * as schema from '@db/schema';
import { ROLE } from '@cio/utils/constants';
import type {
  TLiveTrainingRsvpResponse,
  TLiveTrainingRsvpRosterQuery,
  TLiveTrainingRsvpUpdate
} from '@cio/utils/validation/course';

type RsvpSession = {
  employeeId: string;
  startsAt: string;
  revision: string;
  response: TLiveTrainingRsvpResponse | null;
  capacity: number | null;
  counts: RsvpCounts | null;
};

type RsvpCounts = { attending: number; waiting: number; unable: number; noResponse: number };

type WaitlistAllocationSession = {
  courseId: string;
  startsAt: string;
  revision: string;
  capacity: number | null;
  counts: RsvpCounts | null;
};

type RsvpRosterRow = {
  name: string;
  employeeCode: string;
  status: TLiveTrainingRsvpResponse | 'no-response';
};

const RSVP_ROSTER_LIMIT = 100;

function eligibleRosterJoins(courseId: SQL, groupId: SQL) {
  return sql`employee e
    join organizationmember om on om.id = e.member_id and om.organization_id = e.organization_id
      and om.status = 'ACTIVE' and om.profile_id is not null
    join groupmember gm on gm.group_id = ${groupId} and gm.profile_id = om.profile_id
      and gm.role_id = ${ROLE.STUDENT}
    join course_enrollment ce on ce.employee_id = e.id and ce.course_id = ${courseId}
      and ce.status = 'ACTIVE'`;
}

function eligibleRosterFilter(organizationId: SQL) {
  return sql`e.organization_id = ${organizationId} and e.status = 'ACTIVE'`;
}

function upcomingRsvpSessionFilter() {
  return sql`${schema.course.status} = 'ACTIVE' and ${schema.course.isPublished} = true
    and ${schema.course.isTemplate} = false and coalesce(${schema.lesson.isUnlocked}, true)
    and length(trim(${schema.lesson.callUrl})) > 0
    and isfinite(${schema.lesson.lessonAt}) and ${schema.lesson.lessonAt} > clock_timestamp()`;
}

export async function getEligibleRsvpSession(
  organizationId: string,
  courseId: string,
  lessonId: string,
  profileId: string,
  client: DbOrTxClient = db,
  lock = false
) {
  const roster = eligibleRosterJoins(sql`${schema.course.id}`, sql`${schema.group.id}`);
  const [session] = await client.execute<RsvpSession>(sql`
    select e.id as "employeeId",
      to_char(${schema.lesson.lessonAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as "startsAt",
      ${schema.lesson.sessionRevision} as revision,
      ${schema.lesson.sessionConfirmationCapacity} as capacity,
      ${lock ? sql`null` : liveTrainingRsvpCountsSql()} as counts,
      (select r.response from live_training_rsvp r where r.lesson_id = ${schema.lesson.id}
        and r.employee_id = e.id and r.revision = ${schema.lesson.sessionRevision}
        and r.starts_at = ${schema.lesson.lessonAt}) as response
    from ${schema.lesson}
    join ${schema.course} on ${schema.course.id} = ${schema.lesson.courseId}
    join ${schema.group} on ${schema.group.id} = ${schema.course.groupId}
    cross join ${roster}
    where ${schema.lesson.id} = ${lessonId} and ${schema.course.id} = ${courseId}
      and ${schema.group.organizationId} = ${organizationId} and om.profile_id = ${profileId}
      and ${eligibleRosterFilter(sql`${schema.group.organizationId}`)} and ${upcomingRsvpSessionFilter()}
    ${lock ? sql`for update of ${schema.lesson} for share of ${schema.course}, ${schema.group}, e, om, gm, ce` : sql``}
  `);
  return session ?? null;
}

export function liveTrainingRsvpCountsSql() {
  const roster = eligibleRosterJoins(sql`${schema.course.id}`, sql`${schema.group.id}`);
  return sql<RsvpCounts | null>`case when ${upcomingRsvpSessionFilter()} then (
    select json_build_object(
      'attending', count(distinct e.id) filter (where r.response = 'attending'),
      'waiting', count(distinct e.id) filter (where r.response = 'waiting'),
      'unable', count(distinct e.id) filter (where r.response = 'unable'),
      'noResponse', count(distinct e.id) filter (where r.response is null)
    )
    from ${roster}
    left join live_training_rsvp r on r.lesson_id = ${schema.lesson.id} and r.employee_id = e.id
      and r.revision = ${schema.lesson.sessionRevision} and r.starts_at = ${schema.lesson.lessonAt}
    where ${eligibleRosterFilter(sql`${schema.group.organizationId}`)}
  ) else null end`;
}

export async function getLiveTrainingRsvpRoster(
  organizationId: string,
  actorId: string,
  { courseId, lessonId, startsAt, revision }: TLiveTrainingRsvpRosterQuery
) {
  const roster = eligibleRosterJoins(sql`${schema.course.id}`, sql`${schema.group.id}`);
  const [result] = await db.execute<{ rows: RsvpRosterRow[]; counts: RsvpCounts | null }>(sql`
    select coalesce((
      select json_agg(roster_row order by roster_row.name, roster_row."employeeCode")
      from (
        select distinct e.fullname as name, e.employee_code as "employeeCode",
          coalesce(r.response, 'no-response') as status
        from ${roster}
        left join live_training_rsvp r on r.lesson_id = ${schema.lesson.id} and r.employee_id = e.id
          and r.revision = ${schema.lesson.sessionRevision} and r.starts_at = ${schema.lesson.lessonAt}
        where ${eligibleRosterFilter(sql`${schema.group.organizationId}`)}
        order by name, "employeeCode"
        limit ${RSVP_ROSTER_LIMIT + 1}
      ) roster_row
    ), '[]'::json) as rows, ${liveTrainingRsvpCountsSql()} as counts
    from ${schema.lesson}
    join ${schema.course} on ${schema.course.id} = ${schema.lesson.courseId}
    join ${schema.group} on ${schema.group.id} = ${schema.course.groupId}
    where ${schema.lesson.id} = ${lessonId} and ${schema.course.id} = ${courseId}
      and ${schema.group.organizationId} = ${organizationId}
      and ${schema.lesson.sessionRevision} = ${revision}
      and date_trunc('milliseconds', ${schema.lesson.lessonAt}) = ${startsAt}::timestamptz
      and ${upcomingRsvpSessionFilter()}
      and exists (
        select 1 from organizationmember actor
        left join employee staff on staff.member_id = actor.id and staff.organization_id = actor.organization_id
        where actor.organization_id = ${schema.group.organizationId} and actor.profile_id = ${actorId}
          and actor.status = 'ACTIVE' and actor.role_id in (${ROLE.ADMIN}, ${ROLE.TUTOR})
          and (staff.id is null or (staff.status = 'ACTIVE' and staff.roles && array['ADMIN', 'LND']::text[]))
      )
  `);
  if (!result) return null;

  return {
    rows: result.rows.slice(0, RSVP_ROSTER_LIMIT),
    counts: result.counts,
    truncated: result.rows.length > RSVP_ROSTER_LIMIT,
    limit: RSVP_ROSTER_LIMIT
  };
}

export async function getWaitlistAllocationSession(lessonId: string, client: DbOrTxClient) {
  const [session] = await client.execute<WaitlistAllocationSession>(sql`
    select ${schema.course.id} as "courseId",
      to_char(${schema.lesson.lessonAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as "startsAt",
      ${schema.lesson.sessionRevision} as revision,
      ${schema.lesson.sessionConfirmationCapacity} as capacity,
      ${liveTrainingRsvpCountsSql()} as counts
    from ${schema.lesson}
    join ${schema.course} on ${schema.course.id} = ${schema.lesson.courseId}
    join ${schema.group} on ${schema.group.id} = ${schema.course.groupId}
    where ${schema.lesson.id} = ${lessonId} and ${upcomingRsvpSessionFilter()}
    for share of ${schema.course}, ${schema.group}
  `);
  return session ?? null;
}

export async function getEligibleLiveTrainingWaiters(lessonId: string, client: DbOrTxClient) {
  const roster = eligibleRosterJoins(sql`${schema.course.id}`, sql`${schema.group.id}`);
  return client.execute<{ employeeId: string; profileId: string }>(sql`
    select e.id as "employeeId", om.profile_id as "profileId"
    from ${schema.lesson}
    join ${schema.course} on ${schema.course.id} = ${schema.lesson.courseId}
    join ${schema.group} on ${schema.group.id} = ${schema.course.groupId}
    cross join ${roster}
    join live_training_rsvp r on r.lesson_id = ${schema.lesson.id} and r.employee_id = e.id
      and r.revision = ${schema.lesson.sessionRevision} and r.starts_at = ${schema.lesson.lessonAt}
      and r.response = 'waiting'
    where ${schema.lesson.id} = ${lessonId}
      and ${eligibleRosterFilter(sql`${schema.group.organizationId}`)} and ${upcomingRsvpSessionFilter()}
    order by r.waiting_since, r.employee_id
    for share of e, om, gm, ce
  `);
}

export async function clearUnlimitedLiveTrainingWaiters(lessonId: string, client: DbOrTxClient) {
  await client.execute(sql`
    delete from live_training_rsvp r using ${schema.lesson}
    where r.lesson_id = ${schema.lesson.id} and ${schema.lesson.id} = ${lessonId}
      and r.revision = ${schema.lesson.sessionRevision} and r.starts_at = ${schema.lesson.lessonAt}
      and ${schema.lesson.sessionConfirmationCapacity} is null and r.response = 'waiting'
  `);
}

export async function writeLiveTrainingRsvp(
  lessonId: string,
  employeeId: string,
  update: TLiveTrainingRsvpUpdate,
  client: DbOrTxClient
) {
  if (update.response === null) {
    const [result] = await client.execute<{ allowed: boolean }>(sql`
      with eligible as (select 1 where ${update.startsAt}::timestamptz > clock_timestamp()),
      deleted as (delete from live_training_rsvp using eligible
        where lesson_id = ${lessonId} and employee_id = ${employeeId}
          and revision = ${update.revision}::uuid and starts_at = ${update.startsAt}::timestamptz returning lesson_id)
      select exists(select 1 from eligible) as allowed
    `);
    return result?.allowed === true;
  }

  const [result] = await client.execute<{ lesson_id: string }>(sql`
    insert into live_training_rsvp (lesson_id, employee_id, starts_at, revision, response, waiting_since)
    select ${lessonId}::uuid, ${employeeId}::uuid, ${update.startsAt}::timestamptz, ${update.revision}::uuid, ${update.response},
      case when ${update.response} = 'waiting' then clock_timestamp() else null end
    where ${update.startsAt}::timestamptz > clock_timestamp()
    on conflict (lesson_id, employee_id) do update set
      starts_at = excluded.starts_at, revision = excluded.revision, response = excluded.response,
      waiting_since = case when live_training_rsvp.response = 'waiting' and excluded.response = 'waiting'
        and live_training_rsvp.revision = excluded.revision and live_training_rsvp.starts_at = excluded.starts_at
        then live_training_rsvp.waiting_since else excluded.waiting_since end
    returning lesson_id
  `);
  return Boolean(result);
}
