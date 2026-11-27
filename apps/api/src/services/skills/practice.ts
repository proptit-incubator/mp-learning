import {
  getSkillsByIds,
  listCallSkillRatings,
  listScenarioSkillIds,
  replaceCallSkillRatings,
  replaceScenarioSkills
} from '@cio/db/queries/skills';
import type { TPracticeCall, TPracticeScenario, TSkill } from '@cio/db/types';
import type { DbOrTxClient } from '@cio/db/drizzle';
import { capPracticeLevel } from '@cio/utils/functions/skill-level';
import type { TPracticeFeedback } from '@cio/utils/validation/practice';
import type { TPracticeSkillLevelInput } from '@cio/utils/validation/skills';

import { AppError, ErrorCodes } from '@api/utils/errors';
import { requireActiveSkills } from './library';

/** The active skills a scenario assesses, in name order. */
export async function getScenarioSkills(scenario: TPracticeScenario, client?: DbOrTxClient): Promise<TSkill[]> {
  const skillIds = (await listScenarioSkillIds([scenario.id], client)).get(scenario.id) ?? [];
  const skills = await getSkillsByIds(scenario.organizationId, skillIds, client);

  return skills.filter((skill) => skill.status === 'ACTIVE').sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

/** Throws 400 unless every id is an active skill of `orgId`. Call before saving the scenario itself. */
export async function validateScenarioSkills(orgId: string, skillIds: string[]) {
  await requireActiveSkills(orgId, skillIds);
}

/** Saves the skills a scenario assesses; validate them first with `validateScenarioSkills`. */
export async function saveScenarioSkills(scenarioId: string, skillIds: string[]) {
  await replaceScenarioSkills(scenarioId, [...new Set(skillIds)]);
}

/** Skill ids of each scenario, for listing scenarios with their skills. */
export async function scenarioSkillIdsById(scenarioIds: string[]) {
  return listScenarioSkillIds(scenarioIds);
}

/** Stores the AI's per-skill grades of an ended call, capped by the scenario's difficulty, replacing older ones. */
export async function recordPracticeSkillGrades(
  call: TPracticeCall,
  scenario: TPracticeScenario,
  feedback: TPracticeFeedback | null,
  client?: DbOrTxClient
) {
  const grades = feedback?.skills ?? [];
  const difficulty = scenario.difficulty as 'EASY' | 'MEDIUM' | 'HARD';

  await replaceCallSkillRatings(
    call.id,
    'PRACTICE',
    grades.map((grade) => ({
      organizationId: call.organizationId,
      profileId: call.profileId,
      skillId: grade.skillId,
      level: capPracticeLevel(grade.level, difficulty),
      source: 'PRACTICE',
      practiceCallId: call.id,
      createdAt: call.endedAt ?? call.startedAt,
      comment: grade.comment
    })),
    client
  );
}

/** Stores a reviewer's level for each skill the scenario assesses, replacing their earlier levels for this call. */
export async function recordReviewSkillLevels(
  call: TPracticeCall,
  scenario: TPracticeScenario,
  reviewerId: string,
  skillLevels: TPracticeSkillLevelInput[],
  comment: string,
  client?: DbOrTxClient
) {
  const skills = call.scenarioSnapshot?.skills ?? (await getScenarioSkills(scenario, client));
  const assessed = new Set(skills.map((skill) => skill.id));
  if (skillLevels.some((entry) => !assessed.has(entry.skillId))) {
    throw new AppError('Skill is not assessed in this scenario', ErrorCodes.VALIDATION_ERROR, 400, 'skillLevels');
  }

  await replaceCallSkillRatings(
    call.id,
    'REVIEW',
    skillLevels.map((entry) => ({
      organizationId: call.organizationId,
      profileId: call.profileId,
      skillId: entry.skillId,
      level: entry.level,
      source: 'REVIEW',
      ratedBy: reviewerId,
      practiceCallId: call.id,
      comment
    })),
    client
  );
}

/** The skills a call assesses with the AI's and the reviewer's level for each, for the call detail. */
export async function getCallSkillLevels(call: TPracticeCall, scenario: TPracticeScenario) {
  return (await getCallSkillAssessment(call, scenario)).skills;
}

export async function getCallSkillAssessment(call: TPracticeCall, scenario: TPracticeScenario) {
  const [skills, ratings] = await Promise.all([
    call.scenarioSnapshot?.skills ?? getScenarioSkills(scenario),
    listCallSkillRatings(call.id)
  ]);

  return {
    skills: skills.map((skill) => ({
      skillId: skill.id,
      name: skill.name,
      levelDescriptors: skill.levelDescriptors,
      aiLevel: ratings.find((rating) => rating.skillId === skill.id && rating.source === 'PRACTICE')?.level ?? null,
      reviewLevel: ratings.find((rating) => rating.skillId === skill.id && rating.source === 'REVIEW')?.level ?? null
    })),
    hasReviewSkillLevel: ratings.some(
      (rating) =>
        rating.source === 'REVIEW' &&
        rating.organizationId === call.organizationId &&
        rating.profileId === call.profileId &&
        rating.ratedBy === call.reviewedBy
    )
  };
}
