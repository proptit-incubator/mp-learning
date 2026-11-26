import {
  listMyOpenPracticeAssignments,
  listOpenPracticeAssignments,
  listPracticeScenarioProgress,
  listPublishedPracticeScenarios
} from '@cio/db/queries/practice';
import {
  getJobRole,
  getSkillEmployeeByProfile,
  listScenarioSkillIds,
  listSkillRatings,
  listSkills
} from '@cio/db/queries/skills';
import {
  pickPracticeRecommendations,
  PRACTICE_PASS_LEVEL,
  type PracticeDifficulty
} from '@cio/utils/functions/practice-grade';
import { summarizeSkillRatings } from '@cio/utils/functions/skill-level';
import type { TSkillRatingSource } from '@cio/utils/validation/skills';

const RECOMMENDATION_LIMIT = 3;
const RECENT_PASS_DAYS = 7;
const DAY_MS = 86_400_000;

const ASSIGNMENT_PREVIEW_LIMIT = 3;

export async function getMyPracticeAssignments(orgId: string, profileId: string, limit = ASSIGNMENT_PREVIEW_LIMIT) {
  return listMyOpenPracticeAssignments(orgId, profileId, limit);
}

/**
 * Everything the learner's practice page shows: scenarios with the skills they assess and the learner's own
 * progress, open assignments, the learner's role skills with current and target level, and what to practise next
 * for the skills still below target.
 */
export async function getPracticeHome(orgId: string, profileId: string) {
  const [scenarios, progress, assignments, skills, employee, ratings] = await Promise.all([
    listPublishedPracticeScenarios(orgId),
    listPracticeScenarioProgress(orgId, profileId),
    listOpenPracticeAssignments(orgId, [profileId]),
    listSkills(orgId),
    getSkillEmployeeByProfile(orgId, profileId),
    listSkillRatings(orgId, [profileId])
  ]);
  const scenarioSkillIds = await listScenarioSkillIds(scenarios.map((scenario) => scenario.id));
  const role = employee?.jobRoleId ? await getJobRole(orgId, employee.jobRoleId) : null;

  const skillById = new Map(skills.map((skill) => [skill.id, skill]));
  const progressById = new Map(progress.map((row) => [row.scenarioId, row]));

  function levelOf(skillId: string) {
    return summarizeSkillRatings(
      ratings
        .filter((rating) => rating.skillId === skillId)
        .map((rating) => ({
          source: rating.source as TSkillRatingSource,
          level: rating.level,
          createdAt: rating.createdAt
        }))
    ).level;
  }

  const roleSkills = (role?.skills ?? [])
    .filter((roleSkill) => skillById.has(roleSkill.skillId))
    .map((roleSkill) => ({
      skillId: roleSkill.skillId,
      name: skillById.get(roleSkill.skillId)!.name,
      level: levelOf(roleSkill.skillId),
      targetLevel: roleSkill.targetLevel
    }));

  const catalog = scenarios.map((scenario) => {
    const own = progressById.get(scenario.id);
    const skillIds = (scenarioSkillIds.get(scenario.id) ?? []).filter((skillId) => skillById.has(skillId));

    return {
      ...scenario,
      skills: skillIds.map((skillId) => ({ id: skillId, name: skillById.get(skillId)!.name })),
      passLevel: PRACTICE_PASS_LEVEL[scenario.difficulty as PracticeDifficulty],
      attempts: own?.attempts ?? 0,
      bestScore: own?.bestScore ?? null,
      passed: Boolean(own?.lastPassedAt)
    };
  });

  const recentCutoff = Date.now() - RECENT_PASS_DAYS * DAY_MS;
  const exclude = new Set([
    ...assignments.map((assignment) => assignment.scenarioId),
    ...progress
      .filter((row) => row.lastPassedAt && Date.parse(row.lastPassedAt) >= recentCutoff)
      .map((row) => row.scenarioId)
  ]);
  const picks = pickPracticeRecommendations(
    roleSkills,
    catalog.map((scenario) => ({
      id: scenario.id,
      difficulty: scenario.difficulty as PracticeDifficulty,
      skillIds: scenario.skills.map((skill) => skill.id)
    })),
    exclude,
    RECOMMENDATION_LIMIT
  );
  const recommendations = picks.map((pick) => {
    const skill = roleSkills.find((roleSkill) => roleSkill.skillId === pick.skillId)!;

    return {
      scenarioId: pick.scenarioId,
      skillId: skill.skillId,
      skillName: skill.name,
      level: skill.level,
      targetLevel: skill.targetLevel
    };
  });

  return {
    jobRole: role ? { id: role.id, name: role.name } : null,
    skills: roleSkills,
    assignments: assignments.map(({ profileId: _profileId, assignedBy: _assignedBy, ...assignment }) => assignment),
    recommendations,
    scenarios: catalog
  };
}
