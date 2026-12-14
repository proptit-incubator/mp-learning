import {
  getJobRole,
  getSkill,
  getSkillEmployeeByProfile,
  listScenariosForSkills,
  listSkillCoursesForLearner,
  listSkillExerciseProgress,
  listSkillExercises,
  listSkillRatings,
  type SkillWithCategory
} from '@cio/db/queries/skills';
import { listEmployeeOnboardingPaths } from '@cio/db/queries/onboarding-path';
import { listPracticeScenarioProgress } from '@cio/db/queries/practice';
import { isSkillProven, skillJourneyStatus } from '@cio/utils/functions/skill-journey';
import type { TSkillRatingSource } from '@cio/utils/validation/skills';

import { AppError, ErrorCodes } from '@api/utils/errors';
import { collectPathTargets, publicSkill, summarizeRatingRows } from './profile';

const HISTORY_LIMIT = 30;

interface SkillTarget {
  targetLevel: number | null;
  roleName: string | null;
  pathNames: string[];
}

/** Where the caller's target for a skill comes from: their job role and their active onboarding paths. */
async function resolveSkillTarget(orgId: string, profileId: string, skill: SkillWithCategory): Promise<SkillTarget> {
  const employee = await getSkillEmployeeByProfile(orgId, profileId);
  if (!employee) return { targetLevel: null, roleName: null, pathNames: [] };

  const [role, onboardingPaths] = await Promise.all([
    employee.jobRoleId ? getJobRole(orgId, employee.jobRoleId) : Promise.resolve(null),
    listEmployeeOnboardingPaths(orgId, employee.employeeId)
  ]);
  const pathTarget = (await collectPathTargets(onboardingPaths, new Map([[skill.id, skill]]))).get(skill.id);
  const roleSkill = role?.skills.find((entry) => entry.skillId === skill.id) ?? null;
  const targetLevel = Math.max(roleSkill?.targetLevel ?? 0, pathTarget?.targetLevel ?? 0) || null;

  return {
    targetLevel,
    roleName: roleSkill ? role!.name : null,
    pathNames: pathTarget?.pathNames ?? []
  };
}

/**
 * One active skill as the caller learns it: the skill and its level descriptors, the caller's level by source,
 * target and history, practice scenarios and published exercises with the caller's best result, and courses that
 * build it with whether the caller is learning them. Throws 404 for an unknown or archived skill.
 */
export async function getSkillDetail(orgId: string, profileId: string, skillId: string) {
  const skill = await getSkill(orgId, skillId);
  if (!skill || skill.status !== 'ACTIVE') throw new AppError('Skill not found', ErrorCodes.SKILL_NOT_FOUND, 404);

  const [target, ratings, scenarios, scenarioProgress, exercises, courses] = await Promise.all([
    resolveSkillTarget(orgId, profileId, skill),
    listSkillRatings(orgId, [profileId], [skillId]),
    listScenariosForSkills(orgId, [skillId]),
    listPracticeScenarioProgress(orgId, profileId),
    listSkillExercises(orgId, skillId, ['PUBLISHED']),
    listSkillCoursesForLearner(orgId, skillId, profileId)
  ]);
  const exerciseProgress = await listSkillExerciseProgress(
    profileId,
    exercises.map((exercise) => exercise.id)
  );

  const summary = summarizeRatingRows(ratings);
  const isProven = target.targetLevel !== null && isSkillProven(skillJourneyStatus(summary, target.targetLevel));
  const progressByScenario = new Map(scenarioProgress.map((row) => [row.scenarioId, row]));
  const progressByExercise = new Map(exerciseProgress.map((row) => [row.exerciseId, row]));

  return {
    skill: publicSkill(skill),
    level: summary.level,
    source: summary.source,
    bySource: summary.bySource,
    isProven,
    target,
    scenarios: scenarios.map((scenario) => {
      const own = progressByScenario.get(scenario.id);

      return {
        id: scenario.id,
        title: scenario.title,
        difficulty: scenario.difficulty,
        attempts: own?.attempts ?? 0,
        bestScore: own?.bestScore ?? null,
        passed: Boolean(own?.lastPassedAt)
      };
    }),
    exercises: exercises.map((exercise) => {
      const own = progressByExercise.get(exercise.id);

      return {
        id: exercise.id,
        title: exercise.title,
        description: exercise.description,
        level: exercise.level,
        passPercent: exercise.passPercent,
        questionCount: exercise.questions.length,
        attempts: own?.attempts ?? 0,
        bestScore: own?.bestScore ?? null,
        passed: own?.passed ?? false
      };
    }),
    courses,
    history: ratings.slice(0, HISTORY_LIMIT).map((rating) => ({
      id: rating.id,
      level: rating.level,
      source: rating.source as TSkillRatingSource,
      comment: rating.comment,
      createdAt: rating.createdAt,
      ratedByName: rating.ratedByName,
      practiceCallId: rating.practiceCallId,
      scenarioTitle: rating.scenarioTitle,
      courseId: rating.courseId,
      courseTitle: rating.courseTitle,
      exerciseTitle: rating.exerciseTitle
    }))
  };
}
