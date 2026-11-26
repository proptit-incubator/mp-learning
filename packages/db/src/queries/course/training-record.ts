import { ROLE } from '@cio/utils/constants';
import { db, type DbOrTxClient } from '@db/drizzle';
import { sql } from 'drizzle-orm';

type TrainingEvidence = {
  id: string;
  title: string;
  category: 'coursework' | 'certificate';
  status:
    | 'completed'
    | 'waived'
    | 'expired'
    | 'issued'
    | 'revoked'
    | 'certificate_expired'
    | 'superseded'
    | 'reopened'
    | 'legacy';
  date: string | null;
  history: 'past' | 'unavailable' | null;
  courseId: string | null;
};

export async function listOwnTrainingEvidence(
  organizationId: string,
  profileId: string,
  limit: number,
  client: DbOrTxClient = db
) {
  return client.execute<TrainingEvidence>(sql`
    with scoped_courses as (
      select c.id, c.title, c.group_id, gm.id member_id, gm.certificate_earned_at,
        coalesce(c.certificate -> 'isDownloadable' = 'true'::jsonb, false) certificate_downloadable,
        (c.status = 'ACTIVE' and c.is_published is true and enrollment.id is not null) available,
        coalesce(enrollment.status = 'WAIVED' and
          (enrollment.waiver_expires_at is null or enrollment.waiver_expires_at > now()), false) waived
      from course c
      join "group" g on g.id = c.group_id and g.organization_id = ${organizationId}
      join groupmember gm on gm.group_id = g.id and gm.profile_id = ${profileId} and gm.role_id = ${ROLE.STUDENT}
      join organizationmember om on om.organization_id = g.organization_id and om.profile_id = gm.profile_id
        and om.status = 'ACTIVE'
      join employee e on e.member_id = om.id and e.organization_id = g.organization_id and e.status = 'ACTIVE'
      left join lateral (
        select ce.id, ce.status, ce.waiver_expires_at
        from course_enrollment ce
        where ce.course_id = c.id and ce.employee_id = e.id and ce.status <> 'REVOKED'
        order by (ce.kind = 'ASSIGNED') desc, ce.created_at desc, ce.id
        limit 1
      ) enrollment on true
      where not c.is_template and not c.public_for_all
    ), cycles as (
      select c.*, r.id record_id, r.cycle_number, r.completed_at, r.valid_until, r.reopened_at,
        not exists (
          select 1 from course_completion_record newer
          where newer.course_id = r.course_id and newer.profile_id = r.profile_id
            and newer.cycle_number > r.cycle_number
        ) latest
      from scoped_courses c
      join course_completion_record r on r.course_id = c.id and r.group_member_id = c.member_id
        and r.profile_id = ${profileId}
    ), issues as (
      select cycle.*, issue.id issue_id, issue.issued_at, issue.expires_at, issue.status issue_status
      from cycles cycle
      join course_certificate_issue issue on issue.course_completion_record_id = cycle.record_id
        and issue.course_id = cycle.id and issue.profile_id = ${profileId}
        and issue.cycle_number = cycle.cycle_number
    ), evidence as (
      select 'coursework-' || record_id id, title, 'coursework' category,
        case when not latest then 'superseded' when reopened_at is not null then 'reopened'
          when valid_until <= now() then 'expired' else 'completed' end status,
        completed_at date,
        case when not available then 'unavailable' when not latest or reopened_at is not null or waived then 'past' end history,
        case when available and latest and reopened_at is null and not waived then cycles.id end course_id
      from cycles
      union all
      select 'certificate-' || issue_id, title, 'certificate',
        case when issue_status <> 'valid' then 'revoked' when not latest then 'superseded'
          when reopened_at is not null then 'reopened' when expires_at <= now() then 'certificate_expired'
          else 'issued' end,
        issued_at,
        case when not available then 'unavailable' when not latest or reopened_at is not null then 'past' end,
        case when available and latest and reopened_at is null and issue_status = 'valid'
          and certificate_downloadable and certificate_earned_at is not null
          and (expires_at is null or expires_at > now()) then issues.id end
      from issues
      union all
      select 'waiver-' || id, title, 'coursework', 'waived', null, null, id
      from scoped_courses where available and waived
      union all
      select 'legacy-' || c.id, c.title, 'certificate', 'legacy', c.certificate_earned_at, null, c.id
      from scoped_courses c
      where c.available and c.certificate_earned_at is not null
        and not exists (select 1 from course other where other.group_id = c.group_id and other.id <> c.id)
        and not exists (select 1 from course_certificate_issue i where i.course_id = c.id and i.profile_id = ${profileId})
        and not exists (select 1 from cycles r where r.id = c.id and r.latest and r.reopened_at is not null)
    )
    select id, title, category, status, date, history, course_id "courseId"
    from evidence
    order by (history is not null), date desc nulls last, id
    limit ${limit}
  `);
}
