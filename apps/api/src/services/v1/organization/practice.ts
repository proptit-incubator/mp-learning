import type { TPublicApiPracticeScenarioResponse, TPublicApiSkillResponse } from '@cio/utils/validation/public-api';
import { listPublishedPracticeScenarios } from '@cio/db/queries/practice';
import { listScenarioSkillIds, listSkills } from '@cio/db/queries/skills';

export async function listPublicApiPracticeScenariosService(
  orgId: string
): Promise<TPublicApiPracticeScenarioResponse[]> {
  const scenarios = await listPublishedPracticeScenarios(orgId);
  const skillIds = await listScenarioSkillIds(scenarios.map((scenario) => scenario.id));

  return scenarios.map((scenario) => ({
    id: scenario.id,
    title: scenario.title,
    summary: scenario.summary,
    topic: scenario.topic,
    difficulty: scenario.difficulty,
    skillIds: skillIds.get(scenario.id) ?? []
  }));
}

export async function listPublicApiSkillsService(orgId: string): Promise<TPublicApiSkillResponse[]> {
  const skills = await listSkills(orgId);

  return skills.map((skill) => ({
    id: skill.id,
    name: skill.name,
    category: skill.categoryName ?? '',
    description: skill.description,
    levelDescriptors: skill.levelDescriptors
  }));
}
