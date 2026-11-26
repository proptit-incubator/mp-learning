import { db, type DbOrTxClient } from '@cio/db/drizzle';
import { learningPath, learningPathEvaluation } from '@cio/db/schema';
import { getEmployeeAccess, lockEmployeeOrganization } from '@cio/db/queries/organization';
import type { TLearningPathEvaluationInput } from '@cio/utils/validation/learning-path';
import { and, eq, sql } from 'drizzle-orm';
import { AppError, ErrorCodes } from '@api/utils/errors';

const PHASES = ['after_learning', 'on_the_job'] as const;
const FOLLOW_UP_DAYS = 14;
const MIN_REPORT_RESPONSES = 5;
type Phase = (typeof PHASES)[number];

type EvaluationEligibility = {
  assignmentId: string;
  pathId: string;
  cycle: string;
  afterLearningAt: string;
  onTheJobAt: string;
  afterLearningSubmitted: boolean;
  onTheJobSubmitted: boolean;
};

async function getEligibility(
  orgId: string,
  profileId: string,
  employeeId: string,
  client: DbOrTxClient,
  pathId?: string
) {
  return client.execute<EvaluationEligibility>(sql`
    select assignment.id "assignmentId", path.id "pathId", evidence.cycle,
      greatest(assignment.created_at, evidence.completed_at) "afterLearningAt",
      greatest(assignment.created_at, evidence.completed_at) + ${FOLLOW_UP_DAYS} * interval '1 day' "onTheJobAt",
      exists (select 1 from learning_path_evaluation r where r.assignment_id = assignment.id
        and r.cycle_key = evidence.cycle and r.phase = 'after_learning') "afterLearningSubmitted",
      exists (select 1 from learning_path_evaluation r where r.assignment_id = assignment.id
        and r.cycle_key = evidence.cycle and r.phase = 'on_the_job') "onTheJobSubmitted"
    from learning_path_assignment assignment
    join learning_path path on path.id = assignment.path_id
      and path.organization_id = ${orgId} and path.evaluation_enabled
    cross join lateral (
      select md5(string_agg(candidate.marker, ':' order by candidate.item_id)) cycle,
        max(candidate.checked_at) completed_at
      from (
        select item.id item_id, case
          when course.id is null or g.organization_id is distinct from path.organization_id then null
          when ce.status = 'WAIVED' and (ce.waiver_expires_at is null or ce.waiver_expires_at > now())
            then 'waived:' || ce.id::text
          when ce.id is not null and completion.id is not null
            and (completion.valid_until is null or completion.valid_until > now()) then 'completed:' || completion.id::text
          else null end marker,
          case when ce.status = 'WAIVED' and (ce.waiver_expires_at is null or ce.waiver_expires_at > now())
            then ce.updated_at else completion.completed_at end checked_at
        from learning_path_course item
        left join course on course.id = item.course_id and course.status = 'ACTIVE' and course.is_published and not course.is_template
        left join "group" g on g.id = course.group_id
        left join lateral (
          select c.id, c.status, c.waiver_expires_at, c.updated_at
          from course_enrollment c where c.course_id = course.id and c.employee_id = assignment.employee_id
            and c.status <> 'REVOKED'
          order by case c.kind when 'ASSIGNED' then 0 else 1 end, c.created_at desc limit 1
        ) ce on true
        left join lateral (
          select cc.id, cc.valid_until, cc.completed_at from course_completion_record cc
          where cc.course_id = course.id and cc.profile_id = ${profileId}
          order by cc.cycle_number desc limit 1
        ) completion on true
        where item.path_id = path.id and item.required
      ) candidate
      having count(*) > 0 and count(candidate.marker) = count(*)
        and bool_or(candidate.marker like 'completed:%')
    ) evidence
    where assignment.employee_id = ${employeeId}
      and ${pathId ? sql`path.id = ${pathId}` : sql`true`}
  `);
}

function toPhases(row: EvaluationEligibility) {
  const now = Date.now();
  return PHASES.map((phase) => {
    const after = phase === 'after_learning';
    const date = new Date(after ? row.afterLearningAt : row.onTheJobAt);
    const submitted = after ? row.afterLearningSubmitted : row.onTheJobSubmitted;
    return { phase, availableAt: date.toISOString(), submitted, available: !submitted && date.getTime() <= now };
  });
}

export async function listMyPathEvaluations(orgId: string, profileId: string) {
  const access = await getEmployeeAccess(orgId, profileId);
  if (!access?.employeeId) return [];

  const rows = await getEligibility(orgId, profileId, access.employeeId, db);
  return rows.map((row) => ({ pathId: row.pathId, cycle: row.cycle, phases: toPhases(row) }));
}

export async function submitPathEvaluation(
  orgId: string,
  profileId: string,
  pathId: string,
  input: TLearningPathEvaluationInput
) {
  return db.transaction(async (transaction) => {
    await lockEmployeeOrganization(orgId, transaction);
    const access = await getEmployeeAccess(orgId, profileId, transaction);
    if (!access?.employeeId) throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);
    const [row] = await getEligibility(orgId, profileId, access.employeeId, transaction, pathId);
    if (!row) throw new AppError('Evaluation not found', ErrorCodes.NOT_FOUND, 404);
    const phase = toPhases(row).find((option) => option.phase === input.phase);
    if (row.cycle !== input.cycle || (!phase?.available && !phase?.submitted)) {
      throw new AppError('Evaluation is not available', ErrorCodes.VALIDATION_ERROR, 409);
    }
    const inserted = await transaction
      .insert(learningPathEvaluation)
      .values({
        assignmentId: row.assignmentId,
        cycleKey: row.cycle,
        phase: input.phase,
        score: 'score' in input ? input.score : null
      })
      .onConflictDoNothing({
        target: [learningPathEvaluation.assignmentId, learningPathEvaluation.cycleKey, learningPathEvaluation.phase]
      })
      .returning({ id: learningPathEvaluation.id });
    return { submitted: true, alreadySubmitted: inserted.length === 0 };
  });
}

export async function setPathEvaluationEnabled(orgId: string, profileId: string, pathId: string, enabled: boolean) {
  return db.transaction(async (transaction) => {
    await lockEmployeeOrganization(orgId, transaction);
    const access = await getEmployeeAccess(orgId, profileId, transaction);
    if (!access?.canAssignTraining) throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);
    const [path] = await transaction
      .update(learningPath)
      .set({ evaluationEnabled: enabled })
      .where(and(eq(learningPath.id, pathId), eq(learningPath.organizationId, orgId)))
      .returning({ enabled: learningPath.evaluationEnabled });
    if (!path) throw new AppError('Learning path not found', ErrorCodes.NOT_FOUND, 404);
    return path;
  });
}

export async function getPathEvaluationSummary(orgId: string, profileId: string, pathId: string) {
  const access = await getEmployeeAccess(orgId, profileId);
  if (!access?.canViewOrgReports) throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);
  const [path] = await db
    .select({ enabled: learningPath.evaluationEnabled })
    .from(learningPath)
    .where(and(eq(learningPath.id, pathId), eq(learningPath.organizationId, orgId)));
  if (!path) throw new AppError('Learning path not found', ErrorCodes.NOT_FOUND, 404);
  const aggregate = await db.execute<{
    phase: Phase;
    count: number;
    notApplied: number | null;
    average: number | null;
  }>(sql`
    with latest as (
      select distinct on (a.employee_id, r.phase) r.phase, r.score
      from learning_path_evaluation r
      join learning_path_assignment a on a.id = r.assignment_id
      join employee e on e.id = a.employee_id and e.organization_id = ${orgId}
      where a.path_id = ${pathId}
      order by a.employee_id, r.phase, r.submitted_at desc, r.id desc
    )
    select phase, count(*)::int count,
      case when count(*) >= ${MIN_REPORT_RESPONSES} then (count(*) - count(score))::int end "notApplied",
      case when count(score) >= ${MIN_REPORT_RESPONSES} then round(avg(score), 1)::float end average
    from latest group by phase
  `);
  return {
    ...path,
    minimum: MIN_REPORT_RESPONSES,
    phases: PHASES.map((phase) => {
      const data = aggregate.find((item) => item.phase === phase);
      return { phase, count: data?.count ?? 0, notApplied: data?.notApplied ?? null, average: data?.average ?? null };
    })
  };
}
