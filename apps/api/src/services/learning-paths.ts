import { db, type DbOrTxClient } from '@cio/db/drizzle';
import * as schema from '@cio/db/schema';
import {
  ASSIGNABLE_EMPLOYEE_STATUSES,
  createEnrollments,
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
  const courses = await getAvailableCourses(orgId, courseIds, db);
  const byId = new Map(courses.map((course) => [course.id, course.title]));
  const titleByPath = new Map(paths.map(({ id, title }) => [id, title]));

  return paths.map(({ id, title, description, sequential, archivedAt, basedOnPathId, deadlineRemindersEnabled }) => ({
    id,
    title,
    description,
    sequential,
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
  }));
}

export async function createTrainingPath(orgId: string, actorId: string, input: TLearningPathCreate) {
  return db.transaction(async (transaction) => {
    await lockEmployeeOrganization(orgId, transaction);
    await requirePathManager(orgId, actorId, transaction);
    if (input.basedOnPathId) await findPathDefinition(orgId, input.basedOnPathId, transaction);
    const courseIds = input.courses.map(({ courseId }) => courseId);
    const available = await getAvailableCourses(orgId, courseIds, transaction);
    if (available.length !== courseIds.length) throw unavailableCourses();

    const [path] = await transaction
      .insert(schema.learningPath)
      .values({
        organizationId: orgId,
        title: input.title,
        description: input.description,
        sequential: input.sequential,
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

async function pathAssignmentContent(orgId: string, pathId: string, client: DbOrTxClient) {
  const items = await getPathCourses([pathId], client);
  const courseIds = items.flatMap(nonNullCourseId);
  const available = await getAvailableCourses(orgId, courseIds, client);
  if (!items.length || available.length !== items.length) return { error: 'courses' as const };
  return { courseIds };
}

function requireCandidateContent(content: Awaited<ReturnType<typeof pathAssignmentContent>>) {
  if (content.error === 'courses') throw unavailableCourses();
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
    if (!archived) requireCandidateContent(await pathAssignmentContent(orgId, pathId, transaction));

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
    pathAssignmentContent(orgId, pathId, db)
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
    if (input.enabled) requireCandidateContent(await pathAssignmentContent(orgId, path.id, transaction));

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
    const content = await pathAssignmentContent(orgId, rule.pathId, transaction);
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
    const courseIds = requireCandidateContent(await pathAssignmentContent(orgId, pathId, transaction));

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

export type PathReportFilter = {
  employeeId?: string;
  search?: string;
  status?: 'active' | 'completed' | 'overdue' | 'renewing' | 'dueSoon';
};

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
  size = 25
) {
  const query = foldVietnamese(filter.search ?? '');
  const like = '%' + query.replace(/[\\%_]/g, (char) => '\\' + char) + '%';
  const match = query
    ? sql`(
    lower(translate(employee.fullname, ${VIETNAMESE_ACCENTED}, ${VIETNAMESE_PLAIN})) like ${like}
    or lower(translate(employee.employee_code, ${VIETNAMESE_ACCENTED}, ${VIETNAMESE_PLAIN})) like ${like}
  )`
    : sql`true`;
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
    ), ${learningPathStatusCtes(orgId)}, filtered as (
      select * from status where ${filter.status ? sql`path_status = ${filter.status}` : sql`true`}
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
  const { directReports } = await getPathReportAccess(orgId, actorId, pathId, teamOnly);
  const maxRows = 5000;
  const report = await getPathReportPopulation(orgId, pathId, 1, directReports, filter, maxRows);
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
  const { path, access, directReports } = await getPathReportAccess(orgId, actorId, pathId, teamOnly);
  const {
    rows: assignments,
    summary,
    total,
    hasMore
  } = await getPathReportPopulation(orgId, pathId, page, directReports, filter);
  const rows = assignments.map(({ assignmentId, roleRuleId, managerId, employeeStatus, ...assignment }) => {
    return {
      ...assignment,
      automatic: Boolean(roleRuleId),
      canEditDeadline: Boolean(
        !teamOnly &&
          !path.archivedAt &&
          access?.canAssignTraining &&
          ASSIGNABLE_EMPLOYEE_STATUSES.some((status) => status === employeeStatus)
      )
    };
  });

  return {
    path,
    rows,
    page,
    summary,
    total,
    hasMore
  };
}

export async function listMyTrainingPaths(orgId: string, actorId: string) {
  const access = await getEmployeeAccess(orgId, actorId);
  if (!access?.employeeId) return [];

  const assignments = await db
    .select({
      id: schema.learningPath.id,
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

  return assignments.map((assignment) => {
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
      overdue: pathIsOverdue(progress.completed, assignment.dueDate, now),
      nextRequiredItemId: progress.nextRequiredItemId,
      courses: itemDetails.map((item) => ({
        ...item,
        state: item.courseId ? (statusByItem.get(item.id) ?? 'not_started') : ('unavailable' as const)
      }))
    };
  });
}
