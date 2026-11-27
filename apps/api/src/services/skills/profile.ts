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
import { listOpenPracticeAssignments, listUnreviewedPracticeCalls } from '@cio/db/queries/practice';
import type { TSkill } from '@cio/db/types';
import { requiredForRole, roleReadiness } from '@cio/utils/functions/skill-readiness';
import {
  SKILL_RATING_SOURCES,
  type TSkillRatingCreate,
  type TSkillRatingSource,
  type TSkillTeamQuery
} from '@cio/utils/validation/skills';

import { AppError, ErrorCodes } from '@api/utils/errors';
import { resolveProfileAccess, resolveSkillScope } from './access';
import { requireActiveSkills } from './library';
import { summarizeLearningSkill } from './pilot';

const HISTORY_LIMIT = 60;
const RECOMMENDATIONS_PER_SKILL = 3;
const UNREVIEWED_CALL_DAYS = 14;
const UNREVIEWED_CALL_LIMIT = 8;
const WEAK_SKILL_LIMIT = 3;
const DAY_MS = 86_400_000;

type Rating = Awaited<ReturnType<typeof listSkillRatings>>[number];

function publicSkill(skill: TSkill) {
  return {
    id: skill.id,
    name: skill.name,
    category: skill.category,
    icon: skill.icon,
    description: skill.description,
    levelDescriptors: skill.levelDescriptors
  };
}

function gapOf(level: number | null, targetLevel: number | null): number | null {
  if (targetLevel === null) return null;

  return Math.max(0, targetLevel - (level ?? 0));
}

/**
 * One person's skill profile: every skill of their job role with its target, plus any other skill they were rated
 * on, each with the level from the strongest source, the level from every source, the rating history, and
 * practice scenarios and courses for skills still below target. `rolePaths` says how close the person is to every
 * job role of the organization.
 */
export async function getSkillProfile(orgId: string, actorId: string, profileId: string) {
  const { employee, isSelf, canRateAsManager, canManageCourses } = await resolveProfileAccess(
    orgId,
    actorId,
    profileId
  );
  const [role, roles, skills, ratings, assignments] = await Promise.all([
    employee.jobRoleId ? getJobRole(orgId, employee.jobRoleId) : Promise.resolve(null),
    listJobRoles(orgId),
    listSkills(orgId),
    listSkillRatings(orgId, [profileId]),
    listOpenPracticeAssignments(orgId, [profileId])
  ]);

  const skillById = new Map(skills.map((skill) => [skill.id, skill]));
  const roleSkills = new Map((role?.skills ?? []).map((roleSkill) => [roleSkill.skillId, roleSkill]));
  const ratedSkillIds = new Set(ratings.map((rating) => rating.skillId));
  const skillIds = [...roleSkills.keys(), ...[...ratedSkillIds].filter((id) => !roleSkills.has(id))].filter((id) =>
    skillById.has(id)
  );

  const summaryBySkill = new Map(
    skills.map((skill) => [skill.id, summarizeLearningSkill(ratings.filter((rating) => rating.skillId === skill.id), orgId, role?.id)])
  );
  const rolePaths = roles
    .map((candidate) => {
      const required = requiredForRole(candidate.skills.filter((roleSkill) => skillById.has(roleSkill.skillId))).map(
        (roleSkill) => {
          const summary = summaryBySkill.get(roleSkill.skillId)!;

          return { ...roleSkill, level: summary.level, source: summary.source, verified: summary.verified };
        }
      );
      const missing = required.filter((requirement) => (requirement.level ?? 0) < requirement.targetLevel);
      const targetEvidenceSources = SKILL_RATING_SOURCES.filter((source) =>
        required.some(
          (requirement) => requirement.source === source && (requirement.level ?? 0) >= requirement.targetLevel
        )
      );

      return {
        id: candidate.id,
        name: candidate.name,
        imageUrl: candidate.imageUrl,
        salaryMin: candidate.salaryMin,
        salaryMax: candidate.salaryMax,
        jdFileKey: candidate.jdFileKey,
        jdFileName: candidate.jdFileName,
        isCurrent: candidate.id === employee.jobRoleId,
        readiness: roleReadiness(required),
        skillIds: required.map((requirement) => requirement.skillId),
        missingSkillIds: missing.map((requirement) => requirement.skillId),
        unratedSkillIds: missing
          .filter((requirement) => requirement.level === null)
          .map((requirement) => requirement.skillId),
        belowTargetSkillIds: missing
          .filter((requirement) => requirement.level !== null)
          .map((requirement) => requirement.skillId),
        targetEvidenceSources
      };
    })
    .filter((path) => path.skillIds.length > 0)
    .sort(
      (a, b) =>
        Number(b.isCurrent) - Number(a.isCurrent) ||
        a.missingSkillIds.length / a.skillIds.length - b.missingSkillIds.length / b.skillIds.length ||
        a.name.localeCompare(b.name, 'vi')
    );
  const pathSkillIds = new Set(rolePaths.flatMap((path) => path.skillIds));
  const pathSkills = [...pathSkillIds].map((skillId) => {
    const skill = skillById.get(skillId)!;

    return { id: skill.id, name: skill.name, icon: skill.icon };
  });

  const entries = skillIds.map((skillId) => {
    const roleSkill = roleSkills.get(skillId) ?? null;
    const summary = summaryBySkill.get(skillId)!;
    const targetLevel = roleSkill?.targetLevel ?? null;

    return {
      skill: publicSkill(skillById.get(skillId)!),
      inRole: Boolean(roleSkill),
      isCore: roleSkill?.isCore ?? false,
      targetLevel,
      level: summary.level,
      source: summary.source,
      bySource: summary.bySource,
      practiceEvidence: summary.practiceEvidence,
      gap: gapOf(summary.level, targetLevel)
    };
  });

  const gapSkillIds = entries
    .filter((entry) => (entry.gap ?? 0) > 0)
    .sort((left, right) => Number(right.isCore) - Number(left.isCore) || (right.gap ?? 0) - (left.gap ?? 0))
    .map((entry) => entry.skill.id);
  const [scenarios, courses] = await Promise.all([
    listScenariosForSkills(orgId, gapSkillIds),
    listCoursesForSkills(orgId, profileId, gapSkillIds, actorId)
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
    rolePaths,
    learningPilot: true,
    pathSkills,
    skills: entries,
    summary: { roleSkills: roleSkills.size, metTarget },
    history,
    recommendations,
    assignments: assignments.map(({ profileId: _profileId, assignedBy: _assignedBy, ...assignment }) => assignment),
    viewer: { isSelf, canRateAsManager, canAssignPractice: !isSelf && (canRateAsManager || canManageCourses) }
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
 * each cell holding the current level and the role's target, plus how many people of each job role are ready for it.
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
    const roleSkills = new Map((role?.skills ?? []).map((roleSkill) => [roleSkill.skillId, roleSkill]));
    const cells = Object.fromEntries(
      columns.map((column) => {
        const summary = summarizeLearningSkill(ratingsByKey.get(`${employee.profileId}:${column.id}`) ?? [], orgId, role?.id);
        const roleSkill = roleSkills.get(column.id);

        return [
          column.id,
          {
            level: summary.level,
            source: summary.source,
            verified: summary.verified,
            targetLevel: roleSkill?.targetLevel ?? null,
            isCore: roleSkill?.isCore ?? false
          }
        ];
      })
    );
    const requirements = Object.values(cells).flatMap((cell) =>
      cell.targetLevel === null ? [] : [{ ...cell, targetLevel: cell.targetLevel }]
    );

    return {
      profileId: employee.profileId!,
      fullname: employee.fullname,
      employeeCode: employee.employeeCode,
      isDirectReport: managerEmployeeId !== null && employee.managerId === managerEmployeeId,
      jobRoleId: role?.id ?? null,
      jobRoleName: role?.name ?? null,
      departmentId: employee.departmentId,
      readiness: roleReadiness(requirements),
      cells
    };
  });
  const readiness = roles
    .map((role) => {
      const judged = members.filter((member) => member.jobRoleId === role.id && member.readiness !== null);

      return {
        jobRoleId: role.id,
        name: role.name,
        total: judged.length,
        ready: judged.filter((member) => member.readiness === 'READY').length,
        unverified: judged.filter((member) => member.readiness === 'UNVERIFIED').length
      };
    })
    .filter((role) => role.total > 0);

  const weakSkills = columns
    .map((column) => {
      const targeted = members.filter((member) => member.cells[column.id]?.targetLevel);
      const below = targeted.filter((member) => {
        const cell = member.cells[column.id];

        return (cell.level ?? 0) < (cell.targetLevel ?? 0);
      });

      return {
        skillId: column.id,
        name: column.name,
        below: below.map((member) => member.profileId),
        total: targeted.length
      };
    })
    .filter((item) => item.total >= 2 && item.below.length * 2 >= item.total)
    .sort((a, b) => b.below.length / b.total - a.below.length / a.total)
    .slice(0, WEAK_SKILL_LIMIT);
  const [weakScenarios, unreviewedCalls] = await Promise.all([
    listScenariosForSkills(
      orgId,
      weakSkills.map((item) => item.skillId)
    ),
    listUnreviewedPracticeCalls(
      orgId,
      profileIds,
      new Date(Date.now() - UNREVIEWED_CALL_DAYS * DAY_MS).toISOString(),
      UNREVIEWED_CALL_LIMIT
    )
  ]);

  return {
    scope: scope.kind,
    columns,
    members,
    jobRoles: roles.map((role) => ({ id: role.id, name: role.name })),
    readiness,
    actions: {
      weakSkills: weakSkills.map((item) => {
        const scenario = weakScenarios.find((candidate) => candidate.skillId === item.skillId);

        return {
          skillId: item.skillId,
          name: item.name,
          belowProfileIds: item.below,
          total: item.total,
          scenario: scenario ? { id: scenario.id, title: scenario.title } : null
        };
      }),
      unreviewedCalls
    }
  };
}
