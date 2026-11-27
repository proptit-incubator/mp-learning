import { ASSIGNABLE_EMPLOYEE_STATUSES } from '@db/queries/course/enrollment';
import { courseLearningMembershipSql, courseLibraryVisibilitySql } from '@db/queries/course/library';
import type { TJobRole, TNewSkillRating, TSkill } from '@db/types';
import { and, asc, count, desc, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';

import * as schema from '@db/schema';
import { db, type DbOrTxClient } from '@db/drizzle';
import { reportingLineSql } from '@db/queries/organization/employees';

export type SkillValues = Pick<TSkill, 'name' | 'category' | 'icon' | 'description' | 'levelDescriptors'> &
  Partial<Pick<TSkill, 'aliases' | 'status'>>;

export type JobRoleValues = Pick<
  TJobRole,
  'name' | 'description' | 'imageUrl' | 'salaryMin' | 'salaryMax' | 'jdFileKey' | 'jdFileName'
>;

export interface JobRoleSkillValues {
  skillId: string;
  targetLevel: number;
  isCore: boolean;
}

/** The organization's skills, alphabetically within each category. */
export async function listSkills(orgId: string, includeArchived = false) {
  return db
    .select()
    .from(schema.skill)
    .where(
      and(
        eq(schema.skill.organizationId, orgId),
        includeArchived ? undefined : eq(schema.skill.status, 'ACTIVE')
      )
    )
    .orderBy(asc(schema.skill.category), asc(schema.skill.name));
}

export async function getSkillsByIds(orgId: string, skillIds: string[], client: DbOrTxClient = db) {
  if (!skillIds.length) return [];

  return client
    .select()
    .from(schema.skill)
    .where(and(eq(schema.skill.organizationId, orgId), inArray(schema.skill.id, skillIds)));
}

export async function getSkill(orgId: string, skillId: string) {
  const [row] = await db
    .select()
    .from(schema.skill)
    .where(and(eq(schema.skill.organizationId, orgId), eq(schema.skill.id, skillId)))
    .limit(1);

  return row ?? null;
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
  values: Partial<SkillValues>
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
export async function assignEmployeesToJobRole(orgId: string, jobRoleId: string, add: string[], remove: string[], tx: DbOrTxClient) {
    let added = 0;
    let removed = 0;
    let entrants: string[] = [];

    if (add.length) {
      const removedIds = new Set(remove);
      const candidates = await tx.select({ id: schema.employee.id })
        .from(schema.employee)
        .where(and(
          eq(schema.employee.organizationId, orgId),
          inArray(schema.employee.id, add),
          inArray(schema.employee.status, ASSIGNABLE_EMPLOYEE_STATUSES),
          or(isNull(schema.employee.jobRoleId), ne(schema.employee.jobRoleId, jobRoleId))
        ))
        .for('update');
      entrants = candidates.map(({ id }) => id).filter((id) => !removedIds.has(id));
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

    return { added, removed, entrants };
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

export async function listCourseSkills(courseId: string) {
  return db
    .select({
      skillId: schema.courseSkill.skillId,
      level: schema.courseSkill.level,
      name: schema.skill.name,
      category: schema.skill.category
    })
    .from(schema.courseSkill)
    .innerJoin(schema.skill, eq(schema.skill.id, schema.courseSkill.skillId))
    .where(and(eq(schema.courseSkill.courseId, courseId), eq(schema.skill.status, 'ACTIVE')))
    .orderBy(asc(schema.skill.name));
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

export async function insertSkillRatings(rows: TNewSkillRating[]) {
  if (!rows.length) return [];

  return db.insert(schema.skillRating).values(rows).returning();
}

/** Replaces the ratings a practice call produced from one source, so regrading or re-reviewing never doubles them. */
export async function replaceCallSkillRatings(callId: string, source: 'PRACTICE' | 'REVIEW', rows: TNewSkillRating[], client?: DbOrTxClient) {
  const replace = async (transaction: DbOrTxClient) => {
    await transaction
      .delete(schema.skillRating)
      .where(and(eq(schema.skillRating.practiceCallId, callId), eq(schema.skillRating.source, source)));
    if (rows.length) await transaction.insert(schema.skillRating).values(rows);
  };
  if (client) {
    await replace(client);
    return;
  }

  await db.transaction(replace);
}

export async function listCallSkillRatings(callId: string) {
  return db
    .select({
      skillId: schema.skillRating.skillId,
      level: schema.skillRating.level,
      source: schema.skillRating.source,
      organizationId: schema.skillRating.organizationId,
      profileId: schema.skillRating.profileId,
      ratedBy: schema.skillRating.ratedBy
    })
    .from(schema.skillRating)
    .where(eq(schema.skillRating.practiceCallId, callId));
}

/** Ratings of the given people, newest first, with who gave them and which practice scenario produced them. */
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
      ratedByName: schema.profile.fullname,
      scenarioTitle: schema.practiceScenario.title,
      scenarioId: schema.practiceCall.scenarioId,
      gradingRevision: sql<string | null>`case when ${schema.practiceCall.passed} is not null and ${schema.practiceCall.feedback}->>'qaOutcome' is null then ${schema.practiceCall.feedback}->>'gradingRevision' end`
    })
    .from(schema.skillRating)
    .leftJoin(schema.profile, eq(schema.profile.id, schema.skillRating.ratedBy))
    .leftJoin(schema.practiceCall, eq(schema.practiceCall.id, schema.skillRating.practiceCallId))
    .leftJoin(schema.practiceScenario, eq(schema.practiceScenario.id, schema.practiceCall.scenarioId))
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
export async function getSkillEmployeeByProfile(orgId: string, profileId: string, client: DbOrTxClient = db) {
  const [row] = await client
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
export async function listCoursesForSkills(orgId: string, profileId: string, skillIds: string[], viewerId = profileId) {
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
    .innerJoin(schema.skill, eq(schema.skill.id, schema.courseSkill.skillId))
    .innerJoin(schema.course, eq(schema.course.id, schema.courseSkill.courseId))
    .innerJoin(schema.group, eq(schema.group.id, schema.course.groupId))
    .where(
      and(
        inArray(schema.courseSkill.skillId, skillIds),
        eq(schema.skill.organizationId, orgId),
        eq(schema.skill.status, 'ACTIVE'),
        eq(schema.group.organizationId, orgId),
        eq(schema.course.status, 'ACTIVE'),
        eq(schema.course.isPublished, true),
        eq(schema.course.isTemplate, false),
        sql`(${courseLibraryVisibilitySql()} or (${courseLearningMembershipSql(profileId)} and ${viewerId === profileId ? sql`true` : courseLearningMembershipSql(viewerId)}))`
      )
    )
    .orderBy(asc(schema.course.title));
}
