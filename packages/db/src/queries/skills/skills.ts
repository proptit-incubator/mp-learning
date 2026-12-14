import type { TJobRole, TNewSkillRating, TSkill } from '@db/types';
import { and, asc, count, desc, eq, getTableColumns, inArray, isNull, max, ne, sql } from 'drizzle-orm';

import * as schema from '@db/schema';
import { db, type DbOrTxClient } from '@db/drizzle';
import { reportingLineSql } from '@db/queries/organization/employees';

export type SkillValues = Pick<TSkill, 'name' | 'categoryId' | 'icon' | 'description' | 'levelDescriptors'>;

export type JobRoleValues = Pick<
  TJobRole,
  'name' | 'description' | 'imageUrl' | 'salaryMin' | 'salaryMax' | 'jdFileKey' | 'jdFileName'
>;

export interface JobRoleSkillValues {
  skillId: string;
  targetLevel: number;
  isCore: boolean;
}

const skillWithCategoryColumns = {
  ...getTableColumns(schema.skill),
  categoryName: schema.skillCategory.name,
  categoryOrder: schema.skillCategory.order
};

export type SkillWithCategory = TSkill & { categoryName: string | null; categoryOrder: number | null };

/** The organization's skills in category order, uncategorized last, alphabetically within each category. */
export async function listSkills(orgId: string, includeArchived = false): Promise<SkillWithCategory[]> {
  return db
    .select(skillWithCategoryColumns)
    .from(schema.skill)
    .leftJoin(schema.skillCategory, eq(schema.skillCategory.id, schema.skill.categoryId))
    .where(
      and(
        eq(schema.skill.organizationId, orgId),
        includeArchived ? undefined : eq(schema.skill.status, 'ACTIVE')
      )
    )
    .orderBy(
      sql`${schema.skillCategory.order} asc nulls last`,
      asc(schema.skillCategory.name),
      asc(schema.skill.name)
    );
}

export async function getSkillsByIds(orgId: string, skillIds: string[], client: DbOrTxClient = db) {
  if (!skillIds.length) return [];

  return client
    .select()
    .from(schema.skill)
    .where(and(eq(schema.skill.organizationId, orgId), inArray(schema.skill.id, skillIds)));
}

export async function getSkill(orgId: string, skillId: string): Promise<SkillWithCategory | null> {
  const [row] = await db
    .select(skillWithCategoryColumns)
    .from(schema.skill)
    .leftJoin(schema.skillCategory, eq(schema.skillCategory.id, schema.skill.categoryId))
    .where(and(eq(schema.skill.organizationId, orgId), eq(schema.skill.id, skillId)))
    .limit(1);

  return row ?? null;
}

export async function listSkillCategories(orgId: string) {
  return db
    .select()
    .from(schema.skillCategory)
    .where(eq(schema.skillCategory.organizationId, orgId))
    .orderBy(asc(schema.skillCategory.order), asc(schema.skillCategory.name));
}

export async function getSkillCategory(orgId: string, categoryId: string) {
  const [row] = await db
    .select()
    .from(schema.skillCategory)
    .where(and(eq(schema.skillCategory.organizationId, orgId), eq(schema.skillCategory.id, categoryId)))
    .limit(1);

  return row ?? null;
}

export async function isSkillCategoryNameTaken(orgId: string, name: string, exceptCategoryId?: string) {
  const [row] = await db
    .select({ id: schema.skillCategory.id })
    .from(schema.skillCategory)
    .where(
      and(
        eq(schema.skillCategory.organizationId, orgId),
        sql`lower(${schema.skillCategory.name}) = lower(${name})`,
        exceptCategoryId ? ne(schema.skillCategory.id, exceptCategoryId) : undefined
      )
    )
    .limit(1);

  return Boolean(row);
}

/** Adds a category after the organization's last one. */
export async function insertSkillCategory(orgId: string, name: string) {
  const [last] = await db
    .select({ order: max(schema.skillCategory.order) })
    .from(schema.skillCategory)
    .where(eq(schema.skillCategory.organizationId, orgId));
  const [row] = await db
    .insert(schema.skillCategory)
    .values({ organizationId: orgId, name, order: (last?.order ?? -1) + 1 })
    .returning();

  return row;
}

export async function updateSkillCategory(orgId: string, categoryId: string, name: string) {
  const [row] = await db
    .update(schema.skillCategory)
    .set({ name, updatedAt: new Date().toISOString() })
    .where(and(eq(schema.skillCategory.organizationId, orgId), eq(schema.skillCategory.id, categoryId)))
    .returning();

  return row ?? null;
}

/** Deletes a category; its skills become uncategorized. False when it is not a category of `orgId`. */
export async function deleteSkillCategory(orgId: string, categoryId: string) {
  const deleted = await db
    .delete(schema.skillCategory)
    .where(and(eq(schema.skillCategory.organizationId, orgId), eq(schema.skillCategory.id, categoryId)))
    .returning({ id: schema.skillCategory.id });

  return deleted.length > 0;
}

/** Sets each category's order to its index in `categoryIds`; ids outside `orgId` are ignored. */
export async function reorderSkillCategories(orgId: string, categoryIds: string[]) {
  const updatedAt = new Date().toISOString();

  await db.transaction(async (tx) => {
    for (const [order, categoryId] of categoryIds.entries()) {
      await tx
        .update(schema.skillCategory)
        .set({ order, updatedAt })
        .where(and(eq(schema.skillCategory.organizationId, orgId), eq(schema.skillCategory.id, categoryId)));
    }
  });
}

/** Creates the named categories `orgId` lacks and returns every category id by lower-cased name. */
export async function ensureSkillCategories(orgId: string, names: string[]) {
  const existing = await listSkillCategories(orgId);
  const idByName = new Map(existing.map((category) => [category.name.toLowerCase(), category.id]));

  for (const name of new Set(names)) {
    if (idByName.has(name.toLowerCase())) continue;

    const created = await insertSkillCategory(orgId, name);
    idByName.set(name.toLowerCase(), created.id);
  }

  return idByName;
}

export async function insertSkill(orgId: string, createdBy: string, values: SkillValues) {
  const [row] = await db
    .insert(schema.skill)
    .values({ organizationId: orgId, createdBy, ...values })
    .returning();

  return row;
}

export async function updateSkill(
  orgId: string,
  skillId: string,
  values: Partial<SkillValues & { status: 'ACTIVE' | 'ARCHIVED' }>
) {
  const [row] = await db
    .update(schema.skill)
    .set({ ...values, updatedAt: new Date().toISOString() })
    .where(and(eq(schema.skill.organizationId, orgId), eq(schema.skill.id, skillId)))
    .returning();

  return row ?? null;
}

export async function isSkillNameTaken(orgId: string, name: string, exceptSkillId?: string) {
  const [row] = await db
    .select({ id: schema.skill.id })
    .from(schema.skill)
    .where(
      and(
        eq(schema.skill.organizationId, orgId),
        sql`lower(${schema.skill.name}) = lower(${name})`,
        exceptSkillId ? ne(schema.skill.id, exceptSkillId) : undefined
      )
    )
    .limit(1);

  return Boolean(row);
}

async function listRoleSkills(jobRoleIds: string[], client: DbOrTxClient = db) {
  if (!jobRoleIds.length) return [];

  return client
    .select({
      jobRoleId: schema.jobRoleSkill.jobRoleId,
      skillId: schema.jobRoleSkill.skillId,
      targetLevel: schema.jobRoleSkill.targetLevel,
      isCore: schema.jobRoleSkill.isCore
    })
    .from(schema.jobRoleSkill)
    .innerJoin(schema.skill, eq(schema.skill.id, schema.jobRoleSkill.skillId))
    .where(and(inArray(schema.jobRoleSkill.jobRoleId, jobRoleIds), eq(schema.skill.status, 'ACTIVE')))
    .orderBy(desc(schema.jobRoleSkill.isCore), asc(schema.skill.name));
}

/** Every job role with its active skills and how many current employees hold it. */
export async function listJobRoles(orgId: string) {
  const roles = await db
    .select({
      role: schema.jobRole,
      employeeCount: count(schema.employee.id)
    })
    .from(schema.jobRole)
    .leftJoin(
      schema.employee,
      and(eq(schema.employee.jobRoleId, schema.jobRole.id), ne(schema.employee.status, 'LEFT'))
    )
    .where(eq(schema.jobRole.organizationId, orgId))
    .groupBy(schema.jobRole.id)
    .orderBy(asc(schema.jobRole.name));

  const skills = await listRoleSkills(roles.map(({ role }) => role.id));

  return roles.map(({ role, employeeCount }) => ({
    ...role,
    employeeCount,
    skills: skills.filter((row) => row.jobRoleId === role.id).map(({ jobRoleId: _jobRoleId, ...rest }) => rest)
  }));
}

export async function getJobRole(orgId: string, jobRoleId: string, client: DbOrTxClient = db) {
  const [role] = await client
    .select()
    .from(schema.jobRole)
    .where(and(eq(schema.jobRole.organizationId, orgId), eq(schema.jobRole.id, jobRoleId)))
    .limit(1);
  if (!role) return null;

  const skills = await listRoleSkills([role.id], client);

  return { ...role, skills: skills.map(({ jobRoleId: _jobRoleId, ...rest }) => rest) };
}

export async function isJobRoleNameTaken(orgId: string, name: string, exceptJobRoleId?: string) {
  const [row] = await db
    .select({ id: schema.jobRole.id })
    .from(schema.jobRole)
    .where(
      and(
        eq(schema.jobRole.organizationId, orgId),
        sql`lower(${schema.jobRole.name}) = lower(${name})`,
        exceptJobRoleId ? ne(schema.jobRole.id, exceptJobRoleId) : undefined
      )
    )
    .limit(1);

  return Boolean(row);
}

async function replaceRoleSkills(client: DbOrTxClient, jobRoleId: string, skills: JobRoleSkillValues[]) {
  await client.delete(schema.jobRoleSkill).where(eq(schema.jobRoleSkill.jobRoleId, jobRoleId));
  if (skills.length) {
    await client.insert(schema.jobRoleSkill).values(skills.map((skill) => ({ jobRoleId, ...skill })));
  }
}

export async function insertJobRole(
  orgId: string,
  values: JobRoleValues,
  skills: JobRoleSkillValues[]
) {
  return db.transaction(async (tx) => {
    const [role] = await tx
      .insert(schema.jobRole)
      .values({ organizationId: orgId, ...values })
      .returning();
    await replaceRoleSkills(tx, role.id, skills);

    return getJobRole(orgId, role.id, tx);
  });
}

export async function updateJobRole(
  orgId: string,
  jobRoleId: string,
  values: Partial<JobRoleValues>,
  skills: JobRoleSkillValues[] | undefined
) {
  return db.transaction(async (tx) => {
    const [role] = await tx
      .update(schema.jobRole)
      .set({ ...values, updatedAt: new Date().toISOString() })
      .where(and(eq(schema.jobRole.organizationId, orgId), eq(schema.jobRole.id, jobRoleId)))
      .returning();
    if (!role) return null;

    if (skills) await replaceRoleSkills(tx, jobRoleId, skills);

    return getJobRole(orgId, jobRoleId, tx);
  });
}

export async function deleteJobRole(orgId: string, jobRoleId: string) {
  const [row] = await db
    .delete(schema.jobRole)
    .where(and(eq(schema.jobRole.organizationId, orgId), eq(schema.jobRole.id, jobRoleId)))
    .returning({ id: schema.jobRole.id });

  return Boolean(row);
}

/** Moves employees onto `jobRoleId` and clears it from others; only touches employees of `orgId`. */
export async function assignEmployeesToJobRole(orgId: string, jobRoleId: string, add: string[], remove: string[]) {
  return db.transaction(async (tx) => {
    let added = 0;
    let removed = 0;

    if (add.length) {
      const rows = await tx
        .update(schema.employee)
        .set({ jobRoleId })
        .where(and(eq(schema.employee.organizationId, orgId), inArray(schema.employee.id, add)))
        .returning({ id: schema.employee.id });
      added = rows.length;
    }

    if (remove.length) {
      const rows = await tx
        .update(schema.employee)
        .set({ jobRoleId: null })
        .where(
          and(
            eq(schema.employee.organizationId, orgId),
            eq(schema.employee.jobRoleId, jobRoleId),
            inArray(schema.employee.id, remove)
          )
        )
        .returning({ id: schema.employee.id });
      removed = rows.length;
    }

    return { added, removed };
  });
}

/** Sets or clears one employee's job role; false when the employee is not in `orgId`. */
export async function setEmployeeJobRole(orgId: string, employeeId: string, jobRoleId: string | null) {
  const [row] = await db
    .update(schema.employee)
    .set({ jobRoleId })
    .where(and(eq(schema.employee.organizationId, orgId), eq(schema.employee.id, employeeId)))
    .returning({ id: schema.employee.id });

  return Boolean(row);
}

/** Employees who hold `jobRoleId`, for the role's member list. */
export async function listJobRoleEmployees(orgId: string, jobRoleId: string) {
  return db
    .select({
      id: schema.employee.id,
      fullname: schema.employee.fullname,
      employeeCode: schema.employee.employeeCode,
      jobTitle: schema.employee.jobTitle,
      departmentId: schema.employee.departmentId
    })
    .from(schema.employee)
    .where(
      and(
        eq(schema.employee.organizationId, orgId),
        eq(schema.employee.jobRoleId, jobRoleId),
        ne(schema.employee.status, 'LEFT')
      )
    )
    .orderBy(asc(schema.employee.fullname));
}

export async function listCourseSkills(courseId: string, client: DbOrTxClient = db) {
  return client
    .select({
      skillId: schema.courseSkill.skillId,
      level: schema.courseSkill.level,
      name: schema.skill.name,
      categoryName: schema.skillCategory.name
    })
    .from(schema.courseSkill)
    .innerJoin(schema.skill, eq(schema.skill.id, schema.courseSkill.skillId))
    .leftJoin(schema.skillCategory, eq(schema.skillCategory.id, schema.skill.categoryId))
    .where(and(eq(schema.courseSkill.courseId, courseId), eq(schema.skill.status, 'ACTIVE')))
    .orderBy(asc(schema.skill.name));
}

/** Non-template, non-deleted courses of `orgId` that build the skill, published or not, for skill managers. */
export async function listSkillCourses(orgId: string, skillId: string) {
  return db
    .select({
      id: schema.course.id,
      title: schema.course.title,
      level: schema.courseSkill.level,
      isPublished: schema.course.isPublished
    })
    .from(schema.courseSkill)
    .innerJoin(schema.course, eq(schema.course.id, schema.courseSkill.courseId))
    .innerJoin(schema.group, eq(schema.group.id, schema.course.groupId))
    .where(
      and(
        eq(schema.courseSkill.skillId, skillId),
        eq(schema.group.organizationId, orgId),
        eq(schema.course.isTemplate, false),
        ne(schema.course.status, 'DELETED')
      )
    )
    .orderBy(asc(schema.course.title));
}

export async function replaceCourseSkills(courseId: string, skills: { skillId: string; level: number }[]) {
  await db.transaction(async (tx) => {
    await tx.delete(schema.courseSkill).where(eq(schema.courseSkill.courseId, courseId));
    if (skills.length) {
      await tx.insert(schema.courseSkill).values(skills.map((skill) => ({ courseId, ...skill })));
    }
  });
}

/** Skill ids per scenario, for the scenarios given. */
export async function listScenarioSkillIds(scenarioIds: string[], client: DbOrTxClient = db) {
  const map = new Map<string, string[]>();
  if (!scenarioIds.length) return map;

  const rows = await client
    .select({ scenarioId: schema.practiceScenarioSkill.scenarioId, skillId: schema.practiceScenarioSkill.skillId })
    .from(schema.practiceScenarioSkill)
    .innerJoin(schema.skill, eq(schema.skill.id, schema.practiceScenarioSkill.skillId))
    .where(and(inArray(schema.practiceScenarioSkill.scenarioId, scenarioIds), eq(schema.skill.status, 'ACTIVE')));

  for (const row of rows) {
    map.set(row.scenarioId, [...(map.get(row.scenarioId) ?? []), row.skillId]);
  }

  return map;
}

export async function replaceScenarioSkills(scenarioId: string, skillIds: string[]) {
  await db.transaction(async (tx) => {
    await tx.delete(schema.practiceScenarioSkill).where(eq(schema.practiceScenarioSkill.scenarioId, scenarioId));
    if (skillIds.length) {
      await tx.insert(schema.practiceScenarioSkill).values(skillIds.map((skillId) => ({ scenarioId, skillId })));
    }
  });
}

export async function insertSkillRatings(rows: TNewSkillRating[], client: DbOrTxClient = db) {
  if (!rows.length) return [];

  return client.insert(schema.skillRating).values(rows).returning();
}

/** Replaces the ratings a practice call produced from one source, so regrading or re-reviewing never doubles them. */
export async function replaceCallSkillRatings(callId: string, source: 'PRACTICE' | 'REVIEW', rows: TNewSkillRating[]) {
  await db.transaction(async (tx) => {
    await tx
      .delete(schema.skillRating)
      .where(and(eq(schema.skillRating.practiceCallId, callId), eq(schema.skillRating.source, source)));
    if (rows.length) await tx.insert(schema.skillRating).values(rows);
  });
}

export async function listCallSkillRatings(callId: string) {
  return db
    .select({
      skillId: schema.skillRating.skillId,
      level: schema.skillRating.level,
      source: schema.skillRating.source
    })
    .from(schema.skillRating)
    .where(eq(schema.skillRating.practiceCallId, callId));
}

/** Ratings of the given people, newest first, with who gave them and which scenario, course or exercise produced them. */
export async function listSkillRatings(orgId: string, profileIds: string[], skillIds?: string[]) {
  if (!profileIds.length) return [];

  return db
    .select({
      id: schema.skillRating.id,
      profileId: schema.skillRating.profileId,
      skillId: schema.skillRating.skillId,
      level: schema.skillRating.level,
      source: schema.skillRating.source,
      comment: schema.skillRating.comment,
      createdAt: schema.skillRating.createdAt,
      practiceCallId: schema.skillRating.practiceCallId,
      courseId: schema.skillRating.courseId,
      ratedByName: schema.profile.fullname,
      scenarioTitle: schema.practiceScenario.title,
      courseTitle: schema.course.title,
      exerciseTitle: schema.skillExercise.title
    })
    .from(schema.skillRating)
    .leftJoin(schema.profile, eq(schema.profile.id, schema.skillRating.ratedBy))
    .leftJoin(schema.practiceCall, eq(schema.practiceCall.id, schema.skillRating.practiceCallId))
    .leftJoin(schema.practiceScenario, eq(schema.practiceScenario.id, schema.practiceCall.scenarioId))
    .leftJoin(schema.course, eq(schema.course.id, schema.skillRating.courseId))
    .leftJoin(
      schema.skillExerciseAttempt,
      eq(schema.skillExerciseAttempt.id, schema.skillRating.skillExerciseAttemptId)
    )
    .leftJoin(schema.skillExercise, eq(schema.skillExercise.id, schema.skillExerciseAttempt.skillExerciseId))
    .where(
      and(
        eq(schema.skillRating.organizationId, orgId),
        inArray(schema.skillRating.profileId, profileIds),
        skillIds?.length ? inArray(schema.skillRating.skillId, skillIds) : undefined
      )
    )
    .orderBy(desc(schema.skillRating.createdAt));
}

const skillEmployeeColumns = {
  employeeId: schema.employee.id,
  profileId: schema.organizationmember.profileId,
  fullname: schema.employee.fullname,
  employeeCode: schema.employee.employeeCode,
  jobTitle: schema.employee.jobTitle,
  jobRoleId: schema.employee.jobRoleId,
  departmentId: schema.employee.departmentId,
  managerId: schema.employee.managerId
};

/** The employee record behind a profile in `orgId`, or null for people without one. */
export async function getSkillEmployeeByProfile(orgId: string, profileId: string) {
  const [row] = await db
    .select(skillEmployeeColumns)
    .from(schema.employee)
    .innerJoin(schema.organizationmember, eq(schema.organizationmember.id, schema.employee.memberId))
    .where(and(eq(schema.employee.organizationId, orgId), eq(schema.organizationmember.profileId, profileId)))
    .limit(1);

  return row ?? null;
}

/**
 * Current employees with an account, in the whole organization or below one manager, optionally narrowed to a job
 * role or department. Employees who left or never activated have no profile to rate.
 */
export async function listSkillEmployees(
  orgId: string,
  managerEmployeeId: string | null,
  filter: { jobRoleId?: string; departmentId?: string } = {}
) {
  return db
    .select(skillEmployeeColumns)
    .from(schema.employee)
    .innerJoin(schema.organizationmember, eq(schema.organizationmember.id, schema.employee.memberId))
    .where(
      and(
        eq(schema.employee.organizationId, orgId),
        eq(schema.employee.status, 'ACTIVE'),
        sql`${schema.organizationmember.profileId} IS NOT NULL`,
        managerEmployeeId ? sql`${schema.employee.id} IN ${reportingLineSql(managerEmployeeId)}` : undefined,
        filter.jobRoleId ? eq(schema.employee.jobRoleId, filter.jobRoleId) : undefined,
        filter.departmentId ? eq(schema.employee.departmentId, filter.departmentId) : undefined
      )
    )
    .orderBy(asc(schema.employee.fullname));
}

/** Published practice scenarios that assess any of the skills. */
export async function listScenariosForSkills(orgId: string, skillIds: string[]) {
  if (!skillIds.length) return [];

  return db
    .select({
      skillId: schema.practiceScenarioSkill.skillId,
      id: schema.practiceScenario.id,
      title: schema.practiceScenario.title,
      difficulty: schema.practiceScenario.difficulty
    })
    .from(schema.practiceScenarioSkill)
    .innerJoin(schema.practiceScenario, eq(schema.practiceScenario.id, schema.practiceScenarioSkill.scenarioId))
    .where(
      and(
        inArray(schema.practiceScenarioSkill.skillId, skillIds),
        eq(schema.practiceScenario.organizationId, orgId),
        eq(schema.practiceScenario.isPublished, true),
        isNull(schema.practiceScenario.deletedAt)
      )
    )
    .orderBy(asc(schema.practiceScenario.title));
}

/** Published, non-template courses of `orgId` that build any of the skills. */
export async function listCoursesForSkills(orgId: string, skillIds: string[]) {
  if (!skillIds.length) return [];

  return db
    .select({
      skillId: schema.courseSkill.skillId,
      level: schema.courseSkill.level,
      id: schema.course.id,
      title: schema.course.title,
      slug: schema.course.slug,
      logo: schema.course.logo
    })
    .from(schema.courseSkill)
    .innerJoin(schema.course, eq(schema.course.id, schema.courseSkill.courseId))
    .innerJoin(schema.group, eq(schema.group.id, schema.course.groupId))
    .where(
      and(
        inArray(schema.courseSkill.skillId, skillIds),
        eq(schema.group.organizationId, orgId),
        eq(schema.course.isPublished, true),
        eq(schema.course.isTemplate, false)
      )
    )
    .orderBy(asc(schema.course.title));
}
