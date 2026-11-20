import {
  getJobRole,
  insertSkillRatings,
  listCoursesForSkills,
  listJobRoles,
  listScenariosForSkills,
  listSkillEmployees,
  listSkillRatings,
  listSkills
} from '@cio/db/queries/skills';
import type { TSkill } from '@cio/db/types';
import { summarizeSkillRatings, type SkillLevelSummary } from '@cio/utils/functions/skill-level';
import type { TSkillRatingCreate, TSkillRatingSource, TSkillTeamQuery } from '@cio/utils/validation/skills';

import { AppError, ErrorCodes } from '@api/utils/errors';
import { resolveProfileAccess, resolveSkillScope } from './access';
import { requireActiveSkills } from './library';

const HISTORY_LIMIT = 60;
const RECOMMENDATIONS_PER_SKILL = 3;

type Rating = Awaited<ReturnType<typeof listSkillRatings>>[number];

function publicSkill(skill: TSkill) {
  return {
    id: skill.id,
    name: skill.name,
    category: skill.category,
    description: skill.description,
    levelDescriptors: skill.levelDescriptors
  };
}

function summarize(ratings: Rating[]): SkillLevelSummary {
  return summarizeSkillRatings(
    ratings.map((rating) => ({
      source: rating.source as TSkillRatingSource,
      level: rating.level,
      createdAt: rating.createdAt
    }))
  );
}

function gapOf(level: number | null, targetLevel: number | null): number | null {
  if (targetLevel === null) return null;

  return Math.max(0, targetLevel - (level ?? 0));
}

/**
 * One person's skill profile: every skill of their job role with its target, plus any other skill they were rated
 * on, each with the level from the strongest source, the level from every source, the rating history, and
 * practice scenarios and courses for skills still below target.
 */
export async function getSkillProfile(orgId: string, actorId: string, profileId: string) {
  const { employee, isSelf, canRateAsManager } = await resolveProfileAccess(orgId, actorId, profileId);
  const [role, skills, ratings] = await Promise.all([
    employee.jobRoleId ? getJobRole(orgId, employee.jobRoleId) : Promise.resolve(null),
    listSkills(orgId),
    listSkillRatings(orgId, [profileId])
  ]);

  const skillById = new Map(skills.map((skill) => [skill.id, skill]));
  const roleSkills = new Map((role?.skills ?? []).map((roleSkill) => [roleSkill.skillId, roleSkill]));
  const ratedSkillIds = new Set(ratings.map((rating) => rating.skillId));
  const skillIds = [...roleSkills.keys(), ...[...ratedSkillIds].filter((id) => !roleSkills.has(id))].filter((id) =>
    skillById.has(id)
  );

  const entries = skillIds.map((skillId) => {
    const roleSkill = roleSkills.get(skillId) ?? null;
    const summary = summarize(ratings.filter((rating) => rating.skillId === skillId));
    const targetLevel = roleSkill?.targetLevel ?? null;

    return {
      skill: publicSkill(skillById.get(skillId)!),
      inRole: Boolean(roleSkill),
      isCore: roleSkill?.isCore ?? false,
      targetLevel,
      level: summary.level,
      source: summary.source,
      bySource: summary.bySource,
      gap: gapOf(summary.level, targetLevel)
    };
  });

  const gapSkillIds = entries.filter((entry) => (entry.gap ?? 0) > 0).map((entry) => entry.skill.id);
  const [scenarios, courses] = await Promise.all([
    listScenariosForSkills(orgId, gapSkillIds),
    listCoursesForSkills(orgId, gapSkillIds)
  ]);

  const recommendations = gapSkillIds.map((skillId) => ({
    skillId,
    scenarios: scenarios
      .filter((scenario) => scenario.skillId === skillId)
      .slice(0, RECOMMENDATIONS_PER_SKILL)
      .map(({ skillId: _skillId, ...scenario }) => scenario),
    courses: courses
      .filter((course) => course.skillId === skillId)
      .slice(0, RECOMMENDATIONS_PER_SKILL)
      .map(({ skillId: _skillId, ...course }) => course)
  }));

  const metTarget = entries.filter((entry) => entry.inRole && entry.gap === 0).length;
  const history = ratings.slice(0, HISTORY_LIMIT).map((rating) => ({
    id: rating.id,
    skillId: rating.skillId,
    level: rating.level,
    source: rating.source as TSkillRatingSource,
    comment: rating.comment,
    createdAt: rating.createdAt,
    ratedByName: rating.ratedByName,
    practiceCallId: rating.practiceCallId,
    scenarioTitle: rating.scenarioTitle
  }));

  return {
    employee: {
      profileId,
      employeeId: employee.employeeId,
      fullname: employee.fullname,
      employeeCode: employee.employeeCode,
      jobTitle: employee.jobTitle
    },
    jobRole: role ? { id: role.id, name: role.name, description: role.description } : null,
    skills: entries,
    summary: { roleSkills: roleSkills.size, metTarget },
    history,
    recommendations,
    viewer: { isSelf, canRateAsManager }
  };
}

/** Saves a self rating, or a manager rating when the actor manages the person. */
export async function rateSkill(orgId: string, actorId: string, input: TSkillRatingCreate) {
  const { isSelf, canRateAsManager } = await resolveProfileAccess(orgId, actorId, input.profileId);
  if (!isSelf && !canRateAsManager) throw new AppError('Unauthorized', ErrorCodes.FORBIDDEN, 403);

  await requireActiveSkills(orgId, [input.skillId], 'skillId');

  const [rating] = await insertSkillRatings([
    {
      organizationId: orgId,
      profileId: input.profileId,
      skillId: input.skillId,
      level: input.level,
      source: isSelf ? 'SELF' : 'MANAGER',
      ratedBy: actorId,
      comment: input.comment
    }
  ]);

  return rating;
}

/**
 * The skills grid for the actor's scope: one row per employee, one column per skill of the employees' job roles,
 * each cell holding the current level and the role's target.
 */
export async function getTeamSkills(orgId: string, actorId: string, filter: TSkillTeamQuery) {
  const scope = await resolveSkillScope(orgId, actorId);
  const managerEmployeeId = scope.kind === 'reports' ? scope.managerEmployeeId : null;
  const [employees, roles, skills] = await Promise.all([
    listSkillEmployees(orgId, managerEmployeeId, filter),
    listJobRoles(orgId),
    listSkills(orgId)
  ]);

  const roleById = new Map(roles.map((role) => [role.id, role]));
  const skillById = new Map(skills.map((skill) => [skill.id, skill]));
  const columnIds = new Set<string>();
  for (const employee of employees) {
    for (const roleSkill of roleById.get(employee.jobRoleId ?? '')?.skills ?? []) columnIds.add(roleSkill.skillId);
  }

  const profileIds = employees.map((employee) => employee.profileId!).filter(Boolean);
  const ratings = await listSkillRatings(orgId, profileIds, [...columnIds]);
  const ratingsByKey = new Map<string, Rating[]>();
  for (const rating of ratings) {
    const key = `${rating.profileId}:${rating.skillId}`;
    ratingsByKey.set(key, [...(ratingsByKey.get(key) ?? []), rating]);
  }

  const columns = [...columnIds]
    .filter((id) => skillById.has(id))
    .map((id) => publicSkill(skillById.get(id)!))
    .sort((a, b) => a.category.localeCompare(b.category, 'vi') || a.name.localeCompare(b.name, 'vi'));

  const members = employees.map((employee) => {
    const role = roleById.get(employee.jobRoleId ?? '') ?? null;
    const targets = new Map((role?.skills ?? []).map((roleSkill) => [roleSkill.skillId, roleSkill.targetLevel]));
    const cells = Object.fromEntries(
      columns.map((column) => {
        const summary = summarize(ratingsByKey.get(`${employee.profileId}:${column.id}`) ?? []);
        const targetLevel = targets.get(column.id) ?? null;

        return [column.id, { level: summary.level, source: summary.source, targetLevel }];
      })
    );

    return {
      profileId: employee.profileId!,
      fullname: employee.fullname,
      employeeCode: employee.employeeCode,
      jobRoleId: role?.id ?? null,
      jobRoleName: role?.name ?? null,
      departmentId: employee.departmentId,
      cells
    };
  });

  return {
    scope: scope.kind,
    columns,
    members,
    jobRoles: roles.map((role) => ({ id: role.id, name: role.name }))
  };
}
