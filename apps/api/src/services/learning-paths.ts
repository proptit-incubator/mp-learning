import { db, type DbOrTxClient } from '@cio/db/drizzle';
import * as schema from '@cio/db/schema';
import {
  ASSIGNABLE_EMPLOYEE_STATUSES,
  createEnrollments,
  enrollmentStateSql,
  enrollmentValidUntilSql,
  getLearnerEnrollmentSummaries,
  resolveEmployeeIds
} from '@cio/db/queries/course/enrollment';
import { getEmployeeAccess, lockEmployeeOrganization } from '@cio/db/queries/organization';
import {
  directReportFilter,
  getDirectTeamTrainingSummary,
  getRequiredPathCourseDetails,
  learningPathStatusCtes
} from '@cio/db/queries/learning-path/report';
import { getLearningPathProgress, type LearningPathItemEvidence } from '@cio/utils/functions/learning-path-progress';
import type {
  TLearningPathAssignment,
  TLearningPathCreate,
  TLearningPathDeadlineChange,
  TLearningPathQaDecision,
  TLearningPathRoleRule
} from '@cio/utils/validation/learning-path';
import { and, asc, desc, eq, exists, ilike, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import { foldVietnamese, VIETNAMESE_ACCENTED, VIETNAMESE_PLAIN } from '@cio/utils/functions/vietnamese';

import { AppError, ErrorCodes } from '@api/utils/errors';
import { toLearningPathReportCsv } from './learning-path-report-csv';

function unavailableCourses() {
  return new AppError('One or more courses are unavailable', ErrorCodes.VALIDATION_ERROR, 400, 'courses');
}

async function requirePathManager(orgId: string, actorId: string, client: DbOrTxClient = db) {
  const access = await getEmployeeAccess(orgId, actorId, client);
  if (!access?.canAssignTraining) throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);

  return access;
}

async function getAvailableCourses(orgId: string, courseIds: string[], client: DbOrTxClient) {
  if (!courseIds.length) return [];

  return client
    .select({ id: schema.course.id, title: schema.course.title })
    .from(schema.course)
    .innerJoin(schema.group, eq(schema.course.groupId, schema.group.id))
    .where(
      and(
        eq(schema.group.organizationId, orgId),
        eq(schema.course.isTemplate, false),
        eq(schema.course.isPublished, true),
        eq(schema.course.status, 'ACTIVE'),
        inArray(schema.course.id, courseIds)
      )
    );
}

async function getPathCourses(pathIds: string[], client: DbOrTxClient = db) {
  if (!pathIds.length) return [];

  return client
    .select()
    .from(schema.learningPathCourse)
    .where(inArray(schema.learningPathCourse.pathId, pathIds))
    .orderBy(asc(schema.learningPathCourse.position));
}

function nonNullCourseId(item: { courseId: string | null }) {
  return item.courseId ? [item.courseId] : [];
}

export async function searchTrainingPathCourses(orgId: string, actorId: string, search: string) {
  await requirePathManager(orgId, actorId);
  const escapedSearch = foldVietnamese(search).replace(/[\\%_]/g, (character) => '\\' + character);
  const searchPattern = '%' + escapedSearch + '%';

  return db
    .select({ id: schema.course.id, title: schema.course.title })
    .from(schema.course)
    .innerJoin(schema.group, eq(schema.course.groupId, schema.group.id))
    .where(
      and(
        eq(schema.group.organizationId, orgId),
        eq(schema.course.isTemplate, false),
        eq(schema.course.isPublished, true),
        eq(schema.course.status, 'ACTIVE'),
        search
          ? sql`lower(translate(normalize(${schema.course.title}), ${VIETNAMESE_ACCENTED}, ${VIETNAMESE_PLAIN})) like ${searchPattern}`
          : undefined
      )
    )
    .orderBy(asc(schema.course.title), asc(schema.course.id))
    .limit(25);
}

function availableScenarios(orgId: string, client: DbOrTxClient, scenarioId?: string, search?: string) {
  return client
    .select({ id: schema.practiceScenario.id, title: schema.practiceScenario.title })
    .from(schema.practiceScenario)
    .where(
      and(
        eq(schema.practiceScenario.organizationId, orgId),
        eq(schema.practiceScenario.isPublished, true),
        isNull(schema.practiceScenario.deletedAt),
        scenarioId ? eq(schema.practiceScenario.id, scenarioId) : undefined,
        search
          ? ilike(schema.practiceScenario.title, '%' + search.replace(/[\\%_]/g, (character) => '\\' + character) + '%')
          : undefined
      )
    )
    .orderBy(asc(schema.practiceScenario.title), asc(schema.practiceScenario.id))
    .limit(25);
}

export async function searchTrainingPathScenarios(orgId: string, actorId: string, search: string) {
  await requirePathManager(orgId, actorId);
  return availableScenarios(orgId, db, undefined, search);
}

export async function listTrainingPathRoles(orgId: string, actorId: string) {
  await requirePathManager(orgId, actorId);
  return db
    .select({ id: schema.jobRole.id, name: schema.jobRole.name })
    .from(schema.jobRole)
    .where(eq(schema.jobRole.organizationId, orgId))
    .orderBy(asc(schema.jobRole.name), asc(schema.jobRole.id));
}

export async function previewTrainingPathRoleTargets(orgId: string, actorId: string, roleId: string, page?: number) {
  await requirePathManager(orgId, actorId);
  const [role] = await db
    .select({ id: schema.jobRole.id, name: schema.jobRole.name })
    .from(schema.jobRole)
    .where(and(eq(schema.jobRole.id, roleId), eq(schema.jobRole.organizationId, orgId)))
    .limit(1);
  if (!role) throw new AppError('Job role not found', ErrorCodes.JOB_ROLE_NOT_FOUND, 404);

  const maxTargets = 500;
  const pageSize = page === undefined ? maxTargets : 100;
  const offset = ((page ?? 1) - 1) * pageSize;
  const target = and(
    eq(schema.employee.organizationId, orgId),
    eq(schema.employee.jobRoleId, role.id),
    inArray(schema.employee.status, ASSIGNABLE_EMPLOYEE_STATUSES)
  );
  const [employees, [{ total }]] = await Promise.all([
    db
      .select({
        id: schema.employee.id,
        employeeCode: schema.employee.employeeCode,
        fullname: schema.employee.fullname
      })
      .from(schema.employee)
      .where(target)
      .orderBy(asc(schema.employee.fullname), asc(schema.employee.id))
      .limit(pageSize)
      .offset(offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(schema.employee)
      .where(target)
  ]);
  return {
    role,
    employees,
    truncated: total > maxTargets,
    page: page ?? 1,
    pageSize,
    total,
    hasMore: offset + pageSize < total
  };
}

export async function listTrainingPaths(orgId: string, actorId: string) {
  await requirePathManager(orgId, actorId);
  const paths = await db
    .select()
    .from(schema.learningPath)
    .where(eq(schema.learningPath.organizationId, orgId))
    .orderBy(desc(schema.learningPath.createdAt));
  const items = await getPathCourses(paths.map(({ id }) => id));
  const courseIds = [...new Set(items.flatMap(nonNullCourseId))];
  const scenarioIds = [
    ...new Set(paths.flatMap(({ practiceScenarioId }) => (practiceScenarioId ? [practiceScenarioId] : [])))
  ];
  const [courses, scenarios] = await Promise.all([
    getAvailableCourses(orgId, courseIds, db),
    scenarioIds.length
      ? db
          .select({ id: schema.practiceScenario.id, title: schema.practiceScenario.title })
          .from(schema.practiceScenario)
          .where(
            and(
              inArray(schema.practiceScenario.id, scenarioIds),
              eq(schema.practiceScenario.organizationId, orgId),
              eq(schema.practiceScenario.isPublished, true),
              isNull(schema.practiceScenario.deletedAt)
            )
          )
      : []
  ]);
  const byId = new Map(courses.map((course) => [course.id, course.title]));
  const titleByPath = new Map(paths.map(({ id, title }) => [id, title]));
  const titleByScenario = new Map(scenarios.map(({ id, title }) => [id, title]));

  return paths.map(
    ({
      id,
      title,
      description,
      sequential,
      practiceScenarioId,
      archivedAt,
      basedOnPathId,
      deadlineRemindersEnabled
    }) => ({
      id,
      title,
      description,
      sequential,
      practiceScenarioId,
      practiceScenarioTitle: practiceScenarioId ? (titleByScenario.get(practiceScenarioId) ?? null) : null,
      basedOnPathId: basedOnPathId && titleByPath.has(basedOnPathId) ? basedOnPathId : null,
      basedOnTitle: basedOnPathId ? (titleByPath.get(basedOnPathId) ?? null) : null,
      archivedAt: archivedAt ? new Date(archivedAt).toISOString() : null,
      deadlineRemindersEnabled,
      courses: items
        .filter((item) => item.pathId === id)
        .map((item) => ({
          ...item,
          title: item.courseId ? (byId.get(item.courseId) ?? null) : null
        }))
    })
  );
}

export async function createTrainingPath(orgId: string, actorId: string, input: TLearningPathCreate) {
  return db.transaction(async (transaction) => {
    await lockEmployeeOrganization(orgId, transaction);
    await requirePathManager(orgId, actorId, transaction);
    if (input.basedOnPathId) await findPathDefinition(orgId, input.basedOnPathId, transaction);
    const courseIds = input.courses.map(({ courseId }) => courseId);
    const available = await getAvailableCourses(orgId, courseIds, transaction);
    if (available.length !== courseIds.length) throw unavailableCourses();
    if (input.practiceScenarioId && !(await availableScenarios(orgId, transaction, input.practiceScenarioId)).length) {
      throw new AppError('Practice scenario is unavailable', ErrorCodes.VALIDATION_ERROR, 400, 'practiceScenarioId');
    }

    const [path] = await transaction
      .insert(schema.learningPath)
      .values({
        organizationId: orgId,
        title: input.title,
        description: input.description,
        sequential: input.sequential,
        practiceScenarioId: input.practiceScenarioId,
        basedOnPathId: input.basedOnPathId,
        createdBy: actorId
      })
      .returning({ id: schema.learningPath.id });
    const items = input.courses.map((course, index) => ({
      ...course,
      pathId: path.id,
      position: index + 1
    }));
    await transaction.insert(schema.learningPathCourse).values(items);

    return path;
  });
}

async function pathAssignmentContent(orgId: string, pathId: string, scenarioId: string | null, client: DbOrTxClient) {
  const items = await getPathCourses([pathId], client);
  const courseIds = items.flatMap(nonNullCourseId);
  const available = await getAvailableCourses(orgId, courseIds, client);
  if (!items.length || available.length !== items.length) return { error: 'courses' as const };
  if (scenarioId && !(await availableScenarios(orgId, client, scenarioId)).length) {
    return { error: 'practiceScenarioId' as const };
  }
  return { courseIds };
}

function requireCandidateContent(content: Awaited<ReturnType<typeof pathAssignmentContent>>) {
  if (content.error === 'courses') throw unavailableCourses();
  if (content.error) {
    throw new AppError('Practice scenario is unavailable', ErrorCodes.VALIDATION_ERROR, 400, 'practiceScenarioId');
  }
  return content.courseIds;
}

async function insertPathAssignments(
  transaction: DbOrTxClient,
  input: {
    pathId: string;
    courseIds: string[];
    employeeIds: string[];
    assignedBy: string | null;
    dueDate: string | null;
    roleRuleId?: string;
  }
) {
  if (!input.employeeIds.length) return { assigned: 0, existing: 0 };

  const inserted = await transaction
    .insert(schema.learningPathAssignment)
    .values(
      input.employeeIds.map((employeeId) => ({
        pathId: input.pathId,
        employeeId,
        assignedBy: input.assignedBy,
        dueDate: input.dueDate,
        roleRuleId: input.roleRuleId
      }))
    )
    .onConflictDoNothing({ target: [schema.learningPathAssignment.pathId, schema.learningPathAssignment.employeeId] })
    .returning({ employeeId: schema.learningPathAssignment.employeeId });
  if (inserted.length) {
    await createEnrollments(
      {
        courseIds: input.courseIds,
        employeeIds: inserted.map(({ employeeId }) => employeeId),
        kind: 'ASSIGNED',
        assignedBy: input.assignedBy
      },
      transaction
    );
  }

  return { assigned: inserted.length, existing: input.employeeIds.length - inserted.length };
}

async function findPathDefinition(orgId: string, pathId: string, client: DbOrTxClient = db) {
  const [path] = await client
    .select({
      id: schema.learningPath.id,
      practiceScenarioId: schema.learningPath.practiceScenarioId,
      archivedAt: schema.learningPath.archivedAt
    })
    .from(schema.learningPath)
    .where(and(eq(schema.learningPath.id, pathId), eq(schema.learningPath.organizationId, orgId)))
    .limit(1);

  if (!path) throw new AppError('Learning path not found', ErrorCodes.NOT_FOUND, 404);
  return path;
}

function requireActivePath(path: { archivedAt: string | null }) {
  if (path.archivedAt) throw new AppError('Learning path is archived', ErrorCodes.VALIDATION_ERROR, 409, 'archived');
}

export async function setTrainingPathLifecycle(orgId: string, actorId: string, pathId: string, archived: boolean) {
  return db.transaction(async (transaction) => {
    await lockEmployeeOrganization(orgId, transaction);
    await requirePathManager(orgId, actorId, transaction);
    const path = await findPathDefinition(orgId, pathId, transaction);
    if (Boolean(path.archivedAt) === archived) {
      return { id: pathId, archivedAt: path.archivedAt ? new Date(path.archivedAt).toISOString() : null };
    }
    if (!archived)
      requireCandidateContent(await pathAssignmentContent(orgId, pathId, path.practiceScenarioId, transaction));

    const archivedAt = archived ? new Date().toISOString() : null;
    await transaction
      .update(schema.learningPath)
      .set({
        archivedAt,
        archivedBy: archived ? actorId : null,
        ...(archived ? { deadlineRemindersEnabled: false } : {})
      })
      .where(eq(schema.learningPath.id, pathId));
    if (archived) {
      await transaction
        .update(schema.learningPathRoleRule)
        .set({ enabled: false, updatedBy: actorId, updatedAt: archivedAt! })
        .where(and(eq(schema.learningPathRoleRule.pathId, pathId), eq(schema.learningPathRoleRule.enabled, true)));
    }

    return { id: pathId, archivedAt };
  });
}

export async function setTrainingPathReminders(orgId: string, actorId: string, pathId: string, enabled: boolean) {
  return db.transaction(async (transaction) => {
    await lockEmployeeOrganization(orgId, transaction);
    await requirePathManager(orgId, actorId, transaction);
    const path = await findPathDefinition(orgId, pathId, transaction);
    if (enabled) requireActivePath(path);
    await transaction
      .update(schema.learningPath)
      .set({ deadlineRemindersEnabled: enabled })
      .where(eq(schema.learningPath.id, pathId));
    return { id: pathId, enabled };
  });
}

function lookupDeadlineAssignment(orgId: string, pathId: string, employeeId: string, client: DbOrTxClient) {
  return client
    .select({
      id: schema.learningPathAssignment.id,
      dueDate: schema.learningPathAssignment.dueDate,
      dueRevision: schema.learningPathAssignment.dueRevision,
      employeeStatus: schema.employee.status
    })
    .from(schema.learningPathAssignment)
    .innerJoin(schema.employee, eq(schema.employee.id, schema.learningPathAssignment.employeeId))
    .where(
      and(
        eq(schema.learningPathAssignment.pathId, pathId),
        eq(schema.learningPathAssignment.employeeId, employeeId),
        eq(schema.employee.organizationId, orgId)
      )
    )
    .limit(1);
}

function isoDeadline(value: string | null) {
  return value ? new Date(value).toISOString() : null;
}

export async function changeTrainingPathDeadline(
  orgId: string,
  actorId: string,
  pathId: string,
  employeeId: string,
  input: TLearningPathDeadlineChange
) {
  return db.transaction(async (transaction) => {
    await lockEmployeeOrganization(orgId, transaction);
    await requirePathManager(orgId, actorId, transaction);
    requireActivePath(await findPathDefinition(orgId, pathId, transaction));
    const [assignment] = await lookupDeadlineAssignment(orgId, pathId, employeeId, transaction).for('update', {
      of: schema.learningPathAssignment
    });
    if (!assignment) throw new AppError('Learning path assignment not found', ErrorCodes.NOT_FOUND, 404);
    if (!ASSIGNABLE_EMPLOYEE_STATUSES.some((status) => status === assignment.employeeStatus)) {
      throw new AppError('The employee is no longer available', ErrorCodes.VALIDATION_ERROR, 409);
    }
    const previousDueDate = isoDeadline(assignment.dueDate);
    const dueDate = isoDeadline(input.dueDate);
    if (assignment.dueRevision !== input.expectedRevision || previousDueDate !== isoDeadline(input.expectedDueDate)) {
      throw new AppError('Deadline changed; refresh before editing', ErrorCodes.VALIDATION_ERROR, 409);
    }
    if (previousDueDate === dueDate) return { dueDate, dueRevision: assignment.dueRevision, changed: false };
    const dueRevision = assignment.dueRevision + 1;
    await transaction
      .update(schema.learningPathAssignment)
      .set({ dueDate, dueRevision })
      .where(eq(schema.learningPathAssignment.id, assignment.id));
    await transaction.insert(schema.learningPathDeadlineChange).values({
      assignmentId: assignment.id,
      changedBy: actorId,
      previousDueDate,
      dueDate,
      reason: input.reason
    });
    return { dueDate, dueRevision, changed: true };
  });
}

export async function getTrainingPathDeadlineHistory(
  orgId: string,
  actorId: string,
  pathId: string,
  employeeId: string
) {
  await requirePathManager(orgId, actorId);
  await findPathDefinition(orgId, pathId);
  const [assignment] = await lookupDeadlineAssignment(orgId, pathId, employeeId, db);
  if (!assignment) throw new AppError('Learning path assignment not found', ErrorCodes.NOT_FOUND, 404);
  const table = schema.learningPathDeadlineChange;
  const rows = await db
    .select({
      id: table.id,
      previousDueDate: table.previousDueDate,
      dueDate: table.dueDate,
      reason: table.reason,
      changedAt: table.changedAt,
      changedByName: schema.profile.fullname
    })
    .from(table)
    .leftJoin(schema.profile, eq(schema.profile.id, table.changedBy))
    .where(eq(table.assignmentId, assignment.id))
    .orderBy(desc(table.changedAt), desc(table.id))
    .limit(5);
  return rows.map((row) => ({
    ...row,
    previousDueDate: isoDeadline(row.previousDueDate),
    dueDate: isoDeadline(row.dueDate)
  }));
}

export async function listTrainingPathRoleRules(orgId: string, actorId: string, pathId: string) {
  await requirePathManager(orgId, actorId);
  const path = await findPathDefinition(orgId, pathId);

  const [rules, content] = await Promise.all([
    db
      .select({
        roleId: schema.learningPathRoleRule.jobRoleId,
        roleName: schema.jobRole.name,
        dueDays: schema.learningPathRoleRule.dueDays,
        enabled: schema.learningPathRoleRule.enabled
      })
      .from(schema.learningPathRoleRule)
      .innerJoin(schema.jobRole, eq(schema.jobRole.id, schema.learningPathRoleRule.jobRoleId))
      .where(and(eq(schema.learningPathRoleRule.pathId, pathId), eq(schema.jobRole.organizationId, orgId)))
      .orderBy(asc(schema.jobRole.name), asc(schema.jobRole.id)),
    pathAssignmentContent(orgId, pathId, path.practiceScenarioId, db)
  ]);
  return { rules, canAssign: !path.archivedAt && !content.error };
}

export async function saveTrainingPathRoleRule(
  orgId: string,
  actorId: string,
  pathId: string,
  input: TLearningPathRoleRule
) {
  return db.transaction(async (transaction) => {
    await lockEmployeeOrganization(orgId, transaction);
    await requirePathManager(orgId, actorId, transaction);
    const path = await findPathDefinition(orgId, pathId, transaction);
    if (input.enabled) requireActivePath(path);
    const [role] = await transaction
      .select({ id: schema.jobRole.id })
      .from(schema.jobRole)
      .where(and(eq(schema.jobRole.id, input.roleId), eq(schema.jobRole.organizationId, orgId)))
      .for('share');
    if (!role) throw new AppError('Job role not found', ErrorCodes.JOB_ROLE_NOT_FOUND, 404);
    if (input.enabled)
      requireCandidateContent(await pathAssignmentContent(orgId, path.id, path.practiceScenarioId, transaction));

    const values = { enabled: input.enabled, dueDays: input.dueDays, updatedBy: actorId };
    const [rule] = await transaction
      .insert(schema.learningPathRoleRule)
      .values({ pathId, jobRoleId: role.id, createdBy: actorId, ...values })
      .onConflictDoUpdate({
        target: [schema.learningPathRoleRule.pathId, schema.learningPathRoleRule.jobRoleId],
        set: { ...values, updatedAt: new Date().toISOString() }
      })
      .returning({ id: schema.learningPathRoleRule.id });

    return rule;
  });
}

export async function applyTrainingPathRoleRules(
  orgId: string,
  roleId: string,
  employeeIds: string[],
  transaction: DbOrTxClient
) {
  if (!employeeIds.length) return 0;

  const rules = await transaction
    .select({
      pathId: schema.learningPath.id,
      scenarioId: schema.learningPath.practiceScenarioId,
      ruleId: schema.learningPathRoleRule.id,
      dueDays: schema.learningPathRoleRule.dueDays,
      assignedBy: schema.learningPathRoleRule.updatedBy
    })
    .from(schema.learningPathRoleRule)
    .innerJoin(schema.learningPath, eq(schema.learningPath.id, schema.learningPathRoleRule.pathId))
    .where(
      and(
        eq(schema.learningPath.organizationId, orgId),
        isNull(schema.learningPath.archivedAt),
        eq(schema.learningPathRoleRule.jobRoleId, roleId),
        eq(schema.learningPathRoleRule.enabled, true)
      )
    )
    .orderBy(asc(schema.learningPathRoleRule.id));

  const now = Date.now();
  let total = 0;
  for (const rule of rules) {
    const content = await pathAssignmentContent(orgId, rule.pathId, rule.scenarioId, transaction);
    if (content.error) continue;
    const dueDate = rule.dueDays ? new Date(now + rule.dueDays * 86_400_000).toISOString() : null;
    const { assigned } = await insertPathAssignments(transaction, {
      pathId: rule.pathId,
      courseIds: content.courseIds,
      employeeIds,
      roleRuleId: rule.ruleId,
      assignedBy: rule.assignedBy,
      dueDate
    });
    total += assigned;
  }
  return total;
}

export async function assignTrainingPath(
  orgId: string,
  actorId: string,
  pathId: string,
  input: TLearningPathAssignment
) {
  return db.transaction(async (transaction) => {
    await lockEmployeeOrganization(orgId, transaction);
    await requirePathManager(orgId, actorId, transaction);
    const path = await findPathDefinition(orgId, pathId, transaction);
    requireActivePath(path);
    const courseIds = requireCandidateContent(
      await pathAssignmentContent(orgId, pathId, path.practiceScenarioId, transaction)
    );

    const employeeIds = await resolveEmployeeIds(orgId, { employeeIds: input.employeeIds }, transaction);
    if (!employeeIds.length || employeeIds.length !== input.employeeIds.length) {
      throw new AppError('One or more employees are unavailable', ErrorCodes.VALIDATION_ERROR, 400, 'employeeIds');
    }

    return insertPathAssignments(transaction, {
      pathId,
      courseIds,
      employeeIds,
      assignedBy: actorId,
      dueDate: input.dueDate
    });
  });
}

type PathEnrollmentState = { employeeId: string; courseId: string; state: string; validUntil: string | null };

async function getPathEnrollmentStates(employeeIds: string[], courseIds: string[], client: DbOrTxClient = db) {
  if (!employeeIds.length || !courseIds.length) return [];

  return client.execute<PathEnrollmentState>(sql`select distinct on (ce.employee_id, ce.course_id)
      ce.employee_id "employeeId", ce.course_id "courseId", ${enrollmentStateSql('ce')} state,
      ${enrollmentValidUntilSql('ce')} "validUntil"
    from course_enrollment ce
    where ce.status <> 'REVOKED' and ${inArray(sql`ce.employee_id`, employeeIds)} and ${inArray(sql`ce.course_id`, courseIds)}
    order by ce.employee_id, ce.course_id, case ce.kind when 'ASSIGNED' then 0 else 1 end, ce.created_at desc`);
}

function pathEvidence(
  enrollment: { state: string; validUntil: string | null } | undefined
): LearningPathItemEvidence | undefined {
  const state = enrollment?.state;
  if (state === 'completed' || state === 'waived') return state;
  if (state === 'expired' || (enrollment?.validUntil && Date.parse(enrollment.validUntil) <= Date.now()))
    return 'expired';
  return state === 'in_progress' ? state : undefined;
}

function pathIsOverdue(completed: boolean, dueDate: string | null, now: number) {
  return !completed && !!dueDate && Date.parse(dueDate) < now;
}

type QaEvidence = {
  assignmentId: string;
  profileId: string | null;
  scenarioId: string;
  scenarioTitle: string | null;
  callId: string | null;
  callReviewedAt: string | null;
  decision: 'approved' | 'retry' | null;
  decisionCallId: string | null;
  note: string | null;
};

function qaEvidenceSql(orgId: string, predicate: SQL) {
  return sql`
    select a.id "assignmentId", m.profile_id "profileId", p.practice_scenario_id "scenarioId",
      case when s.is_published and s.deleted_at is null then s.title else null end "scenarioTitle",
      attempt.id "callId", attempt.reviewed_at "callReviewedAt",
      verdict.decision, verdict.call_id "decisionCallId", verdict.note
    from learning_path_assignment a
    join learning_path p on p.id = a.path_id and p.organization_id = ${orgId}
    join employee e on e.id = a.employee_id and e.organization_id = p.organization_id
    join practice_scenario s on s.id = p.practice_scenario_id and s.organization_id = p.organization_id
    left join organizationmember m on m.id = e.member_id and m.organization_id = p.organization_id
      and m.status = 'ACTIVE' and e.status = 'ACTIVE'
    left join lateral (
      select greatest(a.created_at, max(ccr.reopened_at)) since
      from learning_path_course item
      join course_completion_record ccr on ccr.course_id = item.course_id and ccr.profile_id = m.profile_id
      where item.path_id = p.id and item.required and ccr.reopened_at is not null
    ) cycle on true
    left join lateral (
      select c.id, case when c.reviewed_by <> c.profile_id
        and (c.review_score is not null or exists (
          select 1 from skill_rating sr
          where sr.practice_call_id = c.id and sr.organization_id = c.organization_id
            and sr.profile_id = c.profile_id and sr.source = 'REVIEW' and sr.rated_by = c.reviewed_by
        ))
        and c.reviewed_at >= c.ended_at then
        to_char(c.reviewed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') end reviewed_at
      from practice_call c
      where c.organization_id = p.organization_id and c.profile_id = m.profile_id
        and c.scenario_id = p.practice_scenario_id and c.started_at >= cycle.since
        and c.status = 'ENDED' and c.ended_at is not null
        and c.transcript @> '[{"speaker":"agent"}]'::jsonb
      order by c.started_at desc, c.id desc
      limit 1
    ) attempt on true
    left join lateral (
      select d.decision, d.call_id, d.note
      from learning_path_qa_decision d
      join practice_call signed on signed.id = d.call_id and signed.started_at >= cycle.since
      where d.assignment_id = a.id
      order by d.created_at desc, d.id desc limit 1
    ) verdict on true
    where ${predicate}
  `;
}

async function getQaEvidence(orgId: string, assignmentIds: string[], client: DbOrTxClient = db) {
  if (!assignmentIds.length) return new Map<string, QaEvidence>();
  const rows = await client.execute<QaEvidence>(qaEvidenceSql(orgId, inArray(sql`a.id`, assignmentIds)));
  return new Map(rows.map((row) => [row.assignmentId, row]));
}

function getReadiness(evidence: QaEvidence | undefined, completed: boolean) {
  if (!evidence) return null;

  const status = !completed
    ? 'coursework'
    : evidence.decision === 'approved'
      ? 'approved'
      : evidence.callId && evidence.decisionCallId === evidence.callId
        ? 'retry'
        : evidence.callId
          ? 'pending'
          : evidence.scenarioTitle
            ? 'practice'
            : 'unavailable';

  return {
    status,
    note: evidence.note,
    scenarioId: evidence.scenarioTitle ? evidence.scenarioId : null,
    scenarioTitle: evidence.scenarioTitle
  };
}

function requiredCoursework(
  items: Awaited<ReturnType<typeof getPathCourses>>,
  enrollmentByCourse: Map<string, PathEnrollmentState>,
  sequential: boolean
) {
  const evidenceByItem = new Map<string, LearningPathItemEvidence>();
  for (const item of items) {
    if (!item.courseId) continue;

    const evidence = pathEvidence(enrollmentByCourse.get(item.courseId));
    if (evidence) evidenceByItem.set(item.id, evidence);
  }
  return getLearningPathProgress({ items, evidenceByItem, sequential });
}

function qaConflict() {
  return new AppError('Readiness changed; refresh and review the current attempt', ErrorCodes.VALIDATION_ERROR, 409);
}

async function requireDirectTeamManager(orgId: string, actorId: string) {
  const access = await getEmployeeAccess(orgId, actorId);
  if (!access?.isManager || !access.employeeId) {
    throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);
  }
  return access.employeeId;
}

export async function getTeamTrainingActionCenter(orgId: string, actorId: string) {
  const managerId = await requireDirectTeamManager(orgId, actorId);
  return getDirectTeamTrainingSummary(orgId, managerId);
}

export async function listTeamTrainingPaths(orgId: string, actorId: string) {
  const managerId = await requireDirectTeamManager(orgId, actorId);
  return db
    .selectDistinct({
      id: schema.learningPath.id,
      title: schema.learningPath.title,
      archivedAt: schema.learningPath.archivedAt
    })
    .from(schema.learningPath)
    .innerJoin(schema.learningPathAssignment, eq(schema.learningPathAssignment.pathId, schema.learningPath.id))
    .innerJoin(schema.employee, eq(schema.employee.id, schema.learningPathAssignment.employeeId))
    .where(and(eq(schema.learningPath.organizationId, orgId), directReportFilter(orgId, managerId)))
    .orderBy(asc(schema.learningPath.title), asc(schema.learningPath.id));
}

export async function decideTrainingPathQa(
  orgId: string,
  actorId: string,
  pathId: string,
  employeeId: string,
  input: TLearningPathQaDecision
) {
  return db.transaction(async (transaction) => {
    await lockEmployeeOrganization(orgId, transaction);
    const access = await getEmployeeAccess(orgId, actorId, transaction);
    const managementId = access?.isManager ? access.employeeId : null;
    if ((!access?.canManageCourses && !managementId) || access?.employeeId === employeeId) {
      throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);
    }

    const [assignment] = await transaction
      .select({
        id: schema.learningPathAssignment.id,
        sequential: schema.learningPath.sequential
      })
      .from(schema.learningPathAssignment)
      .innerJoin(schema.learningPath, eq(schema.learningPathAssignment.pathId, schema.learningPath.id))
      .innerJoin(schema.employee, eq(schema.employee.id, schema.learningPathAssignment.employeeId))
      .where(
        and(
          eq(schema.learningPathAssignment.pathId, pathId),
          eq(schema.learningPathAssignment.employeeId, employeeId),
          eq(schema.learningPath.organizationId, orgId),
          eq(schema.employee.organizationId, orgId),
          !access?.canManageCourses && managementId ? directReportFilter(orgId, managementId) : undefined
        )
      )
      .limit(1)
      .for('share', { of: schema.employee });
    if (!assignment) throw new AppError('Learning path assignment not found', ErrorCodes.NOT_FOUND, 404);

    const evidence = (await getQaEvidence(orgId, [assignment.id], transaction)).get(assignment.id);
    if (
      !evidence ||
      evidence.profileId === actorId ||
      evidence.decision === 'approved' ||
      evidence.decisionCallId === input.callId ||
      evidence.callId !== input.callId ||
      evidence.callReviewedAt !== input.callReviewedAt
    )
      throw qaConflict();

    const items = await getPathCourses([pathId], transaction);
    const available = await getAvailableCourses(orgId, items.flatMap(nonNullCourseId), transaction);
    const states = await getPathEnrollmentStates(
      [employeeId],
      available.map(({ id }) => id),
      transaction
    );
    if (
      !requiredCoursework(items, new Map(states.map((state) => [state.courseId, state])), assignment.sequential)
        .completed
    ) {
      throw qaConflict();
    }

    const [review] = await transaction
      .select({ id: schema.practiceCall.id })
      .from(schema.practiceCall)
      .where(and(eq(schema.practiceCall.id, input.callId), eq(schema.practiceCall.reviewedAt, input.callReviewedAt)))
      .for('share');
    if (!review) throw qaConflict();

    await transaction.insert(schema.learningPathQaDecision).values({
      assignmentId: assignment.id,
      callId: input.callId,
      callReviewedAt: input.callReviewedAt,
      decision: input.decision,
      reviewerId: actorId,
      note: input.note
    });

    return { decision: input.decision };
  });
}

export type PathReportFilter = {
  employeeId?: string;
  search?: string;
  status?: 'active' | 'completed' | 'overdue' | 'renewing' | 'dueSoon';
  qa?: 'call_review' | 'signoff';
};

type QaReportAccess = { actorId: string; canManageCourses: boolean; managerId: string | null };

type PathReportRow = {
  assignmentId: string;
  roleRuleId: string | null;
  employeeId: string;
  employeeCode: string;
  managerId: string | null;
  employeeStatus: string;
  fullname: string;
  dueDate: string | null;
  dueRevision: number;
  requiredSatisfied: number;
  requiredTotal: number;
  requiredExpired: number;
  completed: boolean;
  overdue: boolean;
  dueSoon: boolean;
};

async function getPathReportPopulation(
  orgId: string,
  pathId: string,
  page: number,
  directReports: SQL | undefined,
  filter: PathReportFilter,
  size = 25,
  qaAccess?: QaReportAccess
) {
  const query = foldVietnamese(filter.search ?? '');
  const like = '%' + query.replace(/[\\%_]/g, (char) => '\\' + char) + '%';
  const match = query
    ? sql`(
    lower(translate(employee.fullname, ${VIETNAMESE_ACCENTED}, ${VIETNAMESE_PLAIN})) like ${like}
    or lower(translate(employee.employee_code, ${VIETNAMESE_ACCENTED}, ${VIETNAMESE_PLAIN})) like ${like}
  )`
    : sql`true`;
  const qaMatch = filter.qa
    ? qaAccess?.canManageCourses
      ? sql`true`
      : qaAccess?.managerId
        ? sql`manager_id = ${qaAccess.managerId}`
        : sql`false`
    : null;
  const qaCte = filter.qa
    ? sql`, qa as (${qaEvidenceSql(
        orgId,
        sql`a.id in (
        select id from status where path_status = 'completed' and employee_status = 'ACTIVE' and ${qaMatch}
      )`
      )})`
    : sql``;
  const qaWhere =
    filter.qa && qaAccess
      ? sql`and exists (
        select 1 from qa where qa."assignmentId" = status.id
          and qa."profileId" <> ${qaAccess.actorId} and qa."callId" is not null
          and qa.decision is distinct from 'approved' and qa."decisionCallId" is distinct from qa."callId"
          and ${filter.qa === 'signoff' ? sql`qa."callReviewedAt" is not null` : sql`qa."callReviewedAt" is null`}
      )`
      : filter.qa
        ? sql`and false`
        : sql``;
  const [result] = await db.execute<{
    rows: PathReportRow[];
    summary: {
      assigned: number;
      completed: number;
      overdue: number;
      renewing: number;
      active: number;
      dueSoon: number;
    };
    total: number;
  }>(sql`
    with cohort as (
      select a.id, a.path_id, a.employee_id, a.role_rule_id, a.due_date, a.due_revision, employee.employee_code,
        employee.fullname, employee.manager_id, employee.status employee_status
      from learning_path_assignment a join employee on employee.id = a.employee_id
      where a.path_id = ${pathId} and employee.organization_id = ${orgId}
        and ${directReports ?? sql`true`} and ${match}
        and ${filter.employeeId ? sql`a.employee_id = ${filter.employeeId}` : sql`true`}
    ), ${learningPathStatusCtes(orgId)} ${qaCte}, filtered as (
      select * from status where ${filter.status ? sql`path_status = ${filter.status}` : sql`true`} ${qaWhere}
    ), page as (
      select id "assignmentId", role_rule_id "roleRuleId", employee_id "employeeId",
        employee_code "employeeCode", manager_id "managerId", employee_status "employeeStatus", fullname,
        due_date "dueDate", due_revision "dueRevision", required_satisfied "requiredSatisfied", required_total "requiredTotal",
        required_expired "requiredExpired", path_status = 'completed' completed,
        path_status <> 'completed' and coalesce(due_date < now(), false) overdue,
        path_status = 'dueSoon' "dueSoon"
      from filtered order by fullname, employee_id offset ${(page - 1) * size} limit ${size}
    )
    select coalesce((select jsonb_agg(to_jsonb(page) order by fullname, "employeeId") from page),'[]') rows,
      (select jsonb_build_object(
        'assigned', count(*),
        'completed', count(*) filter (where path_status = 'completed'),
        'renewing', count(*) filter (where path_status = 'renewing'),
        'overdue', count(*) filter (where path_status = 'overdue'),
        'active', count(*) filter (where path_status = 'active'),
        'dueSoon', count(*) filter (where path_status = 'dueSoon')
      ) from status) summary,
      (select count(*)::int from filtered) total
  `);
  return { ...result, hasMore: page * size < result.total };
}

async function getPathReportAccess(orgId: string, actorId: string, pathId: string, teamOnly: boolean) {
  const access = await getEmployeeAccess(orgId, actorId);
  const managerId = access?.isManager ? access.employeeId : null;
  const organizationWide = Boolean(!teamOnly && access?.canViewOrgReports);
  if (!organizationWide && !managerId) throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);

  const directReports = !organizationWide && managerId ? directReportFilter(orgId, managerId) : undefined;
  const reportAssignments = db
    .select({ id: schema.learningPathAssignment.id })
    .from(schema.learningPathAssignment)
    .innerJoin(schema.employee, eq(schema.employee.id, schema.learningPathAssignment.employeeId))
    .where(and(eq(schema.learningPathAssignment.pathId, pathId), directReports));
  const [path] = await db
    .select({
      id: schema.learningPath.id,
      title: schema.learningPath.title,
      sequential: schema.learningPath.sequential,
      practiceScenarioId: schema.learningPath.practiceScenarioId,
      archivedAt: schema.learningPath.archivedAt
    })
    .from(schema.learningPath)
    .where(
      and(
        eq(schema.learningPath.organizationId, orgId),
        eq(schema.learningPath.id, pathId),
        directReports ? exists(reportAssignments) : undefined
      )
    )
    .limit(1);
  if (!path) throw new AppError('Learning path not found', ErrorCodes.NOT_FOUND, 404);

  return { path, access, managerId, directReports };
}

export async function getTrainingPathCourseDetails(
  orgId: string,
  actorId: string,
  pathId: string,
  employeeId: string,
  teamOnly: boolean
) {
  const { directReports } = await getPathReportAccess(orgId, actorId, pathId, teamOnly);
  const courses = await getRequiredPathCourseDetails(orgId, pathId, employeeId, directReports);
  if (!courses) throw new AppError('Learning path assignment not found', ErrorCodes.NOT_FOUND, 404);

  return courses;
}

export async function exportTrainingPathProgress(
  orgId: string,
  actorId: string,
  pathId: string,
  teamOnly: boolean,
  filter: PathReportFilter
) {
  const { access, managerId, directReports } = await getPathReportAccess(orgId, actorId, pathId, teamOnly);
  const maxRows = 5000;
  const report = await getPathReportPopulation(orgId, pathId, 1, directReports, filter, maxRows, {
    actorId,
    canManageCourses: access?.canManageCourses ?? false,
    managerId
  });
  if (report.total > maxRows) {
    throw new AppError('Too many assignments to export; refine your filters', ErrorCodes.VALIDATION_ERROR, 413);
  }
  return toLearningPathReportCsv(report.rows);
}

export async function getTrainingPathProgress(
  orgId: string,
  actorId: string,
  pathId: string,
  page: number,
  teamOnly = false,
  filter: PathReportFilter = {}
) {
  const { path, access, managerId, directReports } = await getPathReportAccess(orgId, actorId, pathId, teamOnly);
  const {
    rows: assignments,
    summary,
    total,
    hasMore
  } = await getPathReportPopulation(orgId, pathId, page, directReports, filter, 25, {
    actorId,
    canManageCourses: access?.canManageCourses ?? false,
    managerId
  });
  const qaEvidence = await getQaEvidence(
    orgId,
    assignments.map(({ assignmentId }) => assignmentId)
  );
  const rows = assignments.map(
    ({ assignmentId, roleRuleId, managerId: directManagerId, employeeStatus, ...assignment }) => {
      const evidence = qaEvidence.get(assignmentId);
      const readiness = getReadiness(evidence, assignment.completed);
      const managerReview = Boolean(
        managerId && directManagerId === managerId && assignment.employeeId !== managerId && employeeStatus === 'ACTIVE'
      );
      const canReview = (access?.canManageCourses || managerReview) && evidence?.profileId !== actorId;
      const callId = canReview && readiness?.status === 'pending' ? (evidence?.callId ?? null) : null;
      return {
        ...assignment,
        automatic: Boolean(roleRuleId),
        canEditDeadline: Boolean(
          !teamOnly &&
            !path.archivedAt &&
            access?.canAssignTraining &&
            ASSIGNABLE_EMPLOYEE_STATUSES.some((status) => status === employeeStatus)
        ),
        readiness: readiness
          ? {
              status: readiness.status,
              callId,
              useTeamReview: Boolean(callId && (teamOnly || !access?.canManageCourses)),
              callReviewedAt: callId ? (evidence?.callReviewedAt ?? null) : null
            }
          : null
      };
    }
  );

  return {
    path,
    rows,
    page,
    summary,
    total,
    hasMore,
    canFilterQa: Boolean(path.practiceScenarioId && (access?.canManageCourses || managerId))
  };
}

export async function listMyTrainingPaths(orgId: string, actorId: string) {
  const access = await getEmployeeAccess(orgId, actorId);
  if (!access?.employeeId) return [];

  const assignments = await db
    .select({
      id: schema.learningPath.id,
      assignmentId: schema.learningPathAssignment.id,
      title: schema.learningPath.title,
      description: schema.learningPath.description,
      sequential: schema.learningPath.sequential,
      dueDate: schema.learningPathAssignment.dueDate
    })
    .from(schema.learningPathAssignment)
    .innerJoin(schema.learningPath, eq(schema.learningPath.id, schema.learningPathAssignment.pathId))
    .where(
      and(
        eq(schema.learningPathAssignment.employeeId, access.employeeId),
        eq(schema.learningPath.organizationId, orgId)
      )
    )
    .orderBy(desc(schema.learningPathAssignment.createdAt));

  const items = await getPathCourses(assignments.map(({ id }) => id));
  const courseIds = [...new Set(items.flatMap(nonNullCourseId))];
  const courses = await getAvailableCourses(orgId, courseIds, db);
  const courseTitleById = new Map(courses.map((course) => [course.id, course.title]));
  const enrollmentByCourse = await getLearnerEnrollmentSummaries(
    actorId,
    courses.map(({ id }) => id)
  );
  const now = Date.now();

  const qaEvidence = await getQaEvidence(
    orgId,
    assignments.map(({ assignmentId }) => assignmentId)
  );

  return assignments.map(({ assignmentId, ...assignment }) => {
    const pathItems = items.filter((item) => item.pathId === assignment.id);
    const evidenceByItem = new Map<string, LearningPathItemEvidence>();
    const itemDetails = pathItems.map((item) => {
      const title = item.courseId ? (courseTitleById.get(item.courseId) ?? null) : null;
      const enrollment = item.courseId ? enrollmentByCourse.get(item.courseId) : undefined;
      const evidence = pathEvidence(enrollment);
      if (evidence) {
        evidenceByItem.set(item.id, evidence);
      }

      return {
        id: item.id,
        required: item.required,
        position: item.position,
        courseId: title ? item.courseId : null,
        title
      };
    });
    const progress = getLearningPathProgress({ items: itemDetails, evidenceByItem, sequential: assignment.sequential });
    const statusByItem = new Map(progress.items.map((item) => [item.id, item.state]));

    return {
      ...assignment,
      requiredTotal: progress.requiredTotal,
      requiredSatisfied: progress.requiredSatisfied,
      requiredExpired: progress.requiredExpired,
      completed: progress.completed,
      readiness: getReadiness(qaEvidence.get(assignmentId), progress.completed),
      overdue: pathIsOverdue(progress.completed, assignment.dueDate, now),
      nextRequiredItemId: progress.nextRequiredItemId,
      courses: itemDetails.map((item) => ({
        ...item,
        state: item.courseId ? (statusByItem.get(item.id) ?? 'not_started') : ('unavailable' as const)
      }))
    };
  });
}
