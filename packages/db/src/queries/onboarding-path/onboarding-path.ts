import type { TOnboardingPath, TOnboardingPathItem, TOnboardingPathStage } from '@db/types';
import { and, asc, desc, eq, inArray, ne, notInArray, sql } from 'drizzle-orm';

import * as schema from '@db/schema';
import { db, type DbOrTxClient } from '@db/drizzle';
import { reportingLineSql } from '@db/queries/organization/employees';

export type OnboardingPathValues = Pick<
  TOnboardingPath,
  'title' | 'description' | 'jobRoleId' | 'targetDays' | 'status' | 'kind' | 'isOpen'
>;

export type OnboardingPathItemValues = Pick<
  TOnboardingPathItem,
  'kind' | 'courseId' | 'skillId' | 'targetLevel' | 'isRequired'
> & { id?: string };

export type OnboardingPathStageValues = Pick<TOnboardingPathStage, 'kind' | 'title' | 'description'> & {
  id?: string;
  items: OnboardingPathItemValues[];
};

const pathColumns = {
  id: schema.onboardingPath.id,
  title: schema.onboardingPath.title,
  description: schema.onboardingPath.description,
  jobRoleId: schema.onboardingPath.jobRoleId,
  jobRoleName: schema.jobRole.name,
  targetDays: schema.onboardingPath.targetDays,
  status: schema.onboardingPath.status,
  kind: schema.onboardingPath.kind,
  isOpen: schema.onboardingPath.isOpen,
  createdAt: schema.onboardingPath.createdAt,
  updatedAt: schema.onboardingPath.updatedAt
};

function pathItemCountSql(kind: 'COURSE' | 'SKILL') {
  return sql<number>`(select count(*)::int from onboarding_path_item count_item
    join onboarding_path_stage count_stage on count_stage.id = count_item.stage_id
    where count_stage.path_id = ${schema.onboardingPath.id} and count_item.kind = ${kind})`;
}

const pathCountColumns = {
  stageCount: sql<number>`(select count(*)::int from onboarding_path_stage count_stage
    where count_stage.path_id = ${schema.onboardingPath.id})`,
  courseCount: pathItemCountSql('COURSE'),
  skillCount: pathItemCountSql('SKILL'),
  memberCount: sql<number>`(select count(*)::int from onboarding_path_member count_member
    join employee count_employee on count_employee.id = count_member.employee_id
    where count_member.path_id = ${schema.onboardingPath.id} and count_employee.status <> 'LEFT')`
};

/** The organization's paths, most recently edited first, with stage, course, skill and current member counts. */
export async function listOnboardingPaths(orgId: string) {
  return db
    .select({ ...pathColumns, ...pathCountColumns })
    .from(schema.onboardingPath)
    .leftJoin(schema.jobRole, eq(schema.jobRole.id, schema.onboardingPath.jobRoleId))
    .where(eq(schema.onboardingPath.organizationId, orgId))
    .orderBy(desc(schema.onboardingPath.updatedAt));
}

export async function getOnboardingPath(orgId: string, pathId: string, client: DbOrTxClient = db) {
  const [row] = await client
    .select(pathColumns)
    .from(schema.onboardingPath)
    .leftJoin(schema.jobRole, eq(schema.jobRole.id, schema.onboardingPath.jobRoleId))
    .where(and(eq(schema.onboardingPath.organizationId, orgId), eq(schema.onboardingPath.id, pathId)))
    .limit(1);

  return row ?? null;
}

/** Creates a path with one untitled stage per kind in `stageKinds`, in that order. */
export async function insertOnboardingPath(
  orgId: string,
  createdBy: string,
  values: OnboardingPathValues,
  stageKinds: readonly string[]
) {
  return db.transaction(async (tx) => {
    const [path] = await tx
      .insert(schema.onboardingPath)
      .values({ organizationId: orgId, createdBy, ...values })
      .returning({ id: schema.onboardingPath.id });
    if (stageKinds.length) {
      await tx
        .insert(schema.onboardingPathStage)
        .values(stageKinds.map((kind, position) => ({ pathId: path.id, kind, position })));
    }

    return getOnboardingPath(orgId, path.id, tx);
  });
}

export async function updateOnboardingPath(orgId: string, pathId: string, values: Partial<OnboardingPathValues>) {
  const [row] = await db
    .update(schema.onboardingPath)
    .set({ ...values, updatedAt: new Date().toISOString() })
    .where(and(eq(schema.onboardingPath.organizationId, orgId), eq(schema.onboardingPath.id, pathId)))
    .returning({ id: schema.onboardingPath.id });
  if (!row) return null;

  return getOnboardingPath(orgId, pathId);
}

export async function deleteOnboardingPath(orgId: string, pathId: string) {
  const [row] = await db
    .delete(schema.onboardingPath)
    .where(and(eq(schema.onboardingPath.organizationId, orgId), eq(schema.onboardingPath.id, pathId)))
    .returning({ id: schema.onboardingPath.id });

  return Boolean(row);
}

/** Stages of the given paths in display order. */
export async function listOnboardingPathStages(pathIds: string[], client: DbOrTxClient = db) {
  if (!pathIds.length) return [];

  return client
    .select()
    .from(schema.onboardingPathStage)
    .where(inArray(schema.onboardingPathStage.pathId, pathIds))
    .orderBy(asc(schema.onboardingPathStage.pathId), asc(schema.onboardingPathStage.position));
}

/** Items of the given paths in display order, with the course or skill each one points at. */
export async function listOnboardingPathItems(pathIds: string[], client: DbOrTxClient = db) {
  if (!pathIds.length) return [];

  return client
    .select({
      id: schema.onboardingPathItem.id,
      pathId: schema.onboardingPathStage.pathId,
      stageId: schema.onboardingPathItem.stageId,
      kind: schema.onboardingPathItem.kind,
      courseId: schema.onboardingPathItem.courseId,
      skillId: schema.onboardingPathItem.skillId,
      targetLevel: schema.onboardingPathItem.targetLevel,
      isRequired: schema.onboardingPathItem.isRequired,
      position: schema.onboardingPathItem.position,
      courseTitle: schema.course.title,
      courseImage: sql<
        string | null
      >`coalesce(nullif(${schema.course.bannerImage}, ''), nullif(${schema.course.logo}, ''))`,
      courseStatus: schema.course.status,
      courseIsTemplate: schema.course.isTemplate,
      courseIsPublished: schema.course.isPublished,
      skillName: schema.skill.name,
      skillIcon: schema.skill.icon,
      skillCategoryName: schema.skillCategory.name,
      skillStatus: schema.skill.status,
      skillLevelDescriptors: schema.skill.levelDescriptors
    })
    .from(schema.onboardingPathItem)
    .innerJoin(schema.onboardingPathStage, eq(schema.onboardingPathStage.id, schema.onboardingPathItem.stageId))
    .leftJoin(schema.course, eq(schema.course.id, schema.onboardingPathItem.courseId))
    .leftJoin(schema.skill, eq(schema.skill.id, schema.onboardingPathItem.skillId))
    .leftJoin(schema.skillCategory, eq(schema.skillCategory.id, schema.skill.categoryId))
    .where(inArray(schema.onboardingPathStage.pathId, pathIds))
    .orderBy(
      asc(schema.onboardingPathStage.pathId),
      asc(schema.onboardingPathStage.position),
      asc(schema.onboardingPathItem.position)
    );
}

async function saveStage(
  tx: DbOrTxClient,
  pathId: string,
  stage: OnboardingPathStageValues,
  position: number,
  existingStageIds: Set<string>
) {
  const values = { kind: stage.kind, title: stage.title, description: stage.description, position };
  if (stage.id && existingStageIds.has(stage.id)) {
    await tx.update(schema.onboardingPathStage).set(values).where(eq(schema.onboardingPathStage.id, stage.id));

    return stage.id;
  }

  const [row] = await tx
    .insert(schema.onboardingPathStage)
    .values({ pathId, ...values })
    .returning({ id: schema.onboardingPathStage.id });

  return row.id;
}

async function saveItem(
  tx: DbOrTxClient,
  stageId: string,
  item: OnboardingPathItemValues,
  position: number,
  existingItemIds: Set<string>
) {
  const values = {
    stageId,
    kind: item.kind,
    courseId: item.courseId,
    skillId: item.skillId,
    targetLevel: item.targetLevel,
    isRequired: item.isRequired,
    position
  };
  if (item.id && existingItemIds.has(item.id)) {
    await tx.update(schema.onboardingPathItem).set(values).where(eq(schema.onboardingPathItem.id, item.id));

    return item.id;
  }

  const [row] = await tx
    .insert(schema.onboardingPathItem)
    .values(values)
    .returning({ id: schema.onboardingPathItem.id });

  return row.id;
}

/**
 * Makes the path's stages and items exactly `stages`: rows whose id belongs to the path are updated, the rest are
 * inserted, and stages or items left out are deleted. Positions follow array order.
 */
export async function replaceOnboardingPathStructure(pathId: string, stages: OnboardingPathStageValues[]) {
  await db.transaction(async (tx) => {
    const existingStages = await tx
      .select({ id: schema.onboardingPathStage.id })
      .from(schema.onboardingPathStage)
      .where(eq(schema.onboardingPathStage.pathId, pathId));
    const existingItems = await tx
      .select({ id: schema.onboardingPathItem.id })
      .from(schema.onboardingPathItem)
      .innerJoin(schema.onboardingPathStage, eq(schema.onboardingPathStage.id, schema.onboardingPathItem.stageId))
      .where(eq(schema.onboardingPathStage.pathId, pathId));
    const existingStageIds = new Set(existingStages.map((row) => row.id));
    const existingItemIds = new Set(existingItems.map((row) => row.id));
    const keptStageIds: string[] = [];
    const keptItemIds: string[] = [];

    for (const [stagePosition, stage] of stages.entries()) {
      const stageId = await saveStage(tx, pathId, stage, stagePosition, existingStageIds);
      keptStageIds.push(stageId);
      for (const [itemPosition, item] of stage.items.entries()) {
        keptItemIds.push(await saveItem(tx, stageId, item, itemPosition, existingItemIds));
      }
    }

    const droppedItemIds = [...existingItemIds].filter((itemId) => !keptItemIds.includes(itemId));
    if (droppedItemIds.length) {
      await tx.delete(schema.onboardingPathItem).where(inArray(schema.onboardingPathItem.id, droppedItemIds));
    }

    await tx
      .delete(schema.onboardingPathStage)
      .where(
        and(
          eq(schema.onboardingPathStage.pathId, pathId),
          keptStageIds.length ? notInArray(schema.onboardingPathStage.id, keptStageIds) : undefined
        )
      );
    await tx
      .update(schema.onboardingPath)
      .set({ updatedAt: new Date().toISOString() })
      .where(eq(schema.onboardingPath.id, pathId));
  });
}

/** Courses of `orgId` among `courseIds`, with what decides whether they can sit on a path and be enrolled in. */
export async function listOrganizationCoursesByIds(orgId: string, courseIds: string[]) {
  if (!courseIds.length) return [];

  return db
    .select({ id: schema.course.id, status: schema.course.status, isTemplate: schema.course.isTemplate })
    .from(schema.course)
    .innerJoin(schema.group, eq(schema.group.id, schema.course.groupId))
    .where(and(eq(schema.group.organizationId, orgId), inArray(schema.course.id, courseIds)));
}

/**
 * Current members of the given paths with their employee facts, in the whole organization or, with
 * `managerEmployeeId`, only below that manager.
 */
export async function listMembersOfOnboardingPaths(pathIds: string[], managerEmployeeId: string | null = null) {
  if (!pathIds.length) return [];

  return db
    .select({
      pathId: schema.onboardingPathMember.pathId,
      employeeId: schema.employee.id,
      profileId: schema.organizationmember.profileId,
      fullname: schema.employee.fullname,
      employeeCode: schema.employee.employeeCode,
      jobTitle: schema.employee.jobTitle,
      status: schema.employee.status,
      departmentId: schema.employee.departmentId,
      department: sql<string>`coalesce(${schema.department.name}, '')`,
      dueDate: schema.onboardingPathMember.dueDate,
      source: schema.onboardingPathMember.source,
      assignedAt: schema.onboardingPathMember.createdAt
    })
    .from(schema.onboardingPathMember)
    .innerJoin(schema.employee, eq(schema.employee.id, schema.onboardingPathMember.employeeId))
    .leftJoin(schema.department, eq(schema.department.id, schema.employee.departmentId))
    .leftJoin(schema.organizationmember, eq(schema.organizationmember.id, schema.employee.memberId))
    .where(
      and(
        inArray(schema.onboardingPathMember.pathId, pathIds),
        ne(schema.employee.status, 'LEFT'),
        managerEmployeeId ? sql`${schema.employee.id} IN ${reportingLineSql(managerEmployeeId)}` : undefined
      )
    )
    .orderBy(asc(schema.employee.fullname));
}

/**
 * Current members of a path with their employee facts, in the whole organization or, with `managerEmployeeId`,
 * only below that manager.
 */
export async function listOnboardingPathMembers(pathId: string, managerEmployeeId: string | null = null) {
  return listMembersOfOnboardingPaths([pathId], managerEmployeeId);
}

/**
 * Puts employees of `orgId` who have not left on the path. With a `dueDate` (including null) it is written for every
 * listed employee, members already on the path included; without one existing members are left untouched.
 * Returns the ids written.
 */
export async function upsertOnboardingPathMembers(
  orgId: string,
  pathId: string,
  employeeIds: string[],
  assignedBy: string,
  dueDate: string | null | undefined
) {
  if (!employeeIds.length) return [];

  const employees = await db
    .select({ id: schema.employee.id })
    .from(schema.employee)
    .where(
      and(
        eq(schema.employee.organizationId, orgId),
        inArray(schema.employee.id, employeeIds),
        ne(schema.employee.status, 'LEFT')
      )
    );
  if (!employees.length) return [];

  const rows = employees.map((employee) => ({
    pathId,
    employeeId: employee.id,
    assignedBy,
    dueDate: dueDate ?? null
  }));
  const insert = db.insert(schema.onboardingPathMember).values(rows);
  const target = [schema.onboardingPathMember.pathId, schema.onboardingPathMember.employeeId];
  const written =
    dueDate === undefined
      ? await insert
          .onConflictDoUpdate({
            target,
            set: { source: 'ASSIGNED', assignedBy },
            setWhere: eq(schema.onboardingPathMember.source, 'SELF')
          })
          .returning({ employeeId: schema.onboardingPathMember.employeeId })
      : await insert
          .onConflictDoUpdate({ target, set: { dueDate, source: 'ASSIGNED', assignedBy } })
          .returning({ employeeId: schema.onboardingPathMember.employeeId });

  return written.map((row) => row.employeeId);
}

export async function removeOnboardingPathMembers(pathId: string, employeeIds: string[]) {
  if (!employeeIds.length) return 0;

  const rows = await db
    .delete(schema.onboardingPathMember)
    .where(
      and(eq(schema.onboardingPathMember.pathId, pathId), inArray(schema.onboardingPathMember.employeeId, employeeIds))
    )
    .returning({ employeeId: schema.onboardingPathMember.employeeId });

  return rows.length;
}

/** ACTIVE paths `employeeId` is on, with the employee's due date; narrowed to one path with `pathId`. */
export async function listEmployeeOnboardingPaths(orgId: string, employeeId: string, pathId?: string) {
  return db
    .select({
      ...pathColumns,
      dueDate: schema.onboardingPathMember.dueDate,
      source: schema.onboardingPathMember.source,
      assignedAt: schema.onboardingPathMember.createdAt
    })
    .from(schema.onboardingPathMember)
    .innerJoin(schema.onboardingPath, eq(schema.onboardingPath.id, schema.onboardingPathMember.pathId))
    .leftJoin(schema.jobRole, eq(schema.jobRole.id, schema.onboardingPath.jobRoleId))
    .where(
      and(
        eq(schema.onboardingPathMember.employeeId, employeeId),
        eq(schema.onboardingPath.organizationId, orgId),
        eq(schema.onboardingPath.status, 'ACTIVE'),
        pathId ? eq(schema.onboardingPath.id, pathId) : undefined
      )
    )
    .orderBy(asc(schema.onboardingPathMember.dueDate), desc(schema.onboardingPathMember.createdAt));
}

/** ACTIVE open paths of `orgId` that `employeeId` is not on yet, with their counts, most recently edited first. */
export async function listOpenOnboardingPaths(orgId: string, employeeId: string) {
  return db
    .select({ ...pathColumns, ...pathCountColumns })
    .from(schema.onboardingPath)
    .leftJoin(schema.jobRole, eq(schema.jobRole.id, schema.onboardingPath.jobRoleId))
    .where(
      and(
        eq(schema.onboardingPath.organizationId, orgId),
        eq(schema.onboardingPath.status, 'ACTIVE'),
        eq(schema.onboardingPath.isOpen, true),
        sql`not exists (select 1 from onboarding_path_member joined
          where joined.path_id = ${schema.onboardingPath.id} and joined.employee_id = ${employeeId})`
      )
    )
    .orderBy(desc(schema.onboardingPath.updatedAt));
}

/** Puts an employee on a path as a self-joined member. Returns false when they were already on it. */
export async function insertSelfOnboardingPathMember(pathId: string, employeeId: string, client: DbOrTxClient = db) {
  const rows = await client
    .insert(schema.onboardingPathMember)
    .values({ pathId, employeeId, source: 'SELF' })
    .onConflictDoNothing()
    .returning({ employeeId: schema.onboardingPathMember.employeeId });

  return rows.length > 0;
}

/** Takes a self-joined employee off a path; members HR or L&D assigned stay. Returns whether a row was removed. */
export async function removeSelfOnboardingPathMember(pathId: string, employeeId: string) {
  const rows = await db
    .delete(schema.onboardingPathMember)
    .where(
      and(
        eq(schema.onboardingPathMember.pathId, pathId),
        eq(schema.onboardingPathMember.employeeId, employeeId),
        eq(schema.onboardingPathMember.source, 'SELF')
      )
    )
    .returning({ employeeId: schema.onboardingPathMember.employeeId });

  return rows.length > 0;
}
