import {
  createPracticeScenario,
  createPracticeScenarios,
  getPracticeScenario,
  listPracticeScenarioTitles,
  listPracticeScenariosWithStats,
  listPublishedPracticeScenarios,
  softDeletePracticeScenario,
  updatePracticeScenario
} from '@cio/db/queries/practice';
import type { TPracticeScenarioCreate, TPracticeScenarioUpdate } from '@cio/utils/validation/practice';

import { AppError, ErrorCodes } from '@api/utils/errors';
import { ensureSkillCategories, insertSkill, listSkills } from '@cio/db/queries/skills';
import { PRACTICE_SAMPLE_SCENARIOS } from './sample-scenarios';
import { PRACTICE_SAMPLE_SCENARIO_SKILLS, PRACTICE_SAMPLE_SKILLS } from './sample-skills';
import { TTS_VOICES } from './voice/tts-stream';
import { saveScenarioSkills, scenarioSkillIdsById, validateScenarioSkills } from '@api/services/skills/practice';

function assertKnownVoice(voiceId: string | null | undefined) {
  if (!voiceId) return;

  if (!(TTS_VOICES as readonly string[]).includes(voiceId)) {
    throw new AppError('Unknown voice', ErrorCodes.VALIDATION_ERROR, 400, 'voiceId');
  }
}

export async function listLearnerPracticeScenarios(orgId: string) {
  const scenarios = await listPublishedPracticeScenarios(orgId);
  const skillIds = await scenarioSkillIdsById(scenarios.map((scenario) => scenario.id));

  return scenarios.map((scenario) => ({ ...scenario, skillIds: skillIds.get(scenario.id) ?? [] }));
}

export async function listManagedPracticeScenarios(orgId: string) {
  const rows = await listPracticeScenariosWithStats(orgId);
  const skillIds = await scenarioSkillIdsById(rows.map(({ scenario }) => scenario.id));

  return rows.map(({ scenario, callCount, averageScore }) => {
    const roundedAverage = averageScore === null ? null : Math.round(Number(averageScore));

    return { ...scenario, callCount, averageScore: roundedAverage, skillIds: skillIds.get(scenario.id) ?? [] };
  });
}

export async function createManagedPracticeScenario(orgId: string, profileId: string, data: TPracticeScenarioCreate) {
  assertKnownVoice(data.voiceId);

  const { skillIds, ...fields } = data;
  await validateScenarioSkills(orgId, skillIds);
  const scenario = await createPracticeScenario({ ...fields, organizationId: orgId, createdBy: profileId });
  await saveScenarioSkills(scenario.id, skillIds);

  return { ...scenario, skillIds };
}

/** Creates the starter skills the organization lacks and returns every starter skill's id by name. */
async function ensureSampleSkills(orgId: string, profileId: string) {
  const existing = await listSkills(orgId, true);
  const idByName = new Map(existing.map((skill) => [skill.name.toLowerCase(), skill.id]));
  const missing = PRACTICE_SAMPLE_SKILLS.filter((sample) => !idByName.has(sample.name.toLowerCase()));
  if (!missing.length) return idByName;

  const categoryIdByName = await ensureSkillCategories(
    orgId,
    missing.map((sample) => sample.categoryName)
  );

  for (const { categoryName, ...sample } of missing) {
    const created = await insertSkill(orgId, profileId, {
      ...sample,
      categoryId: categoryIdByName.get(categoryName.toLowerCase()) ?? null
    });
    idByName.set(sample.name.toLowerCase(), created.id);
  }

  return idByName;
}

/**
 * Adds the starter scenarios the organization does not have yet, together with the skills they are graded on, and
 * links starter scenarios that have no skills to theirs. Returns how many scenarios were added.
 */
export async function addSamplePracticeScenarios(orgId: string, profileId: string) {
  const existingTitles = await listPracticeScenarioTitles(orgId);
  const missingSamples = PRACTICE_SAMPLE_SCENARIOS.filter((sample) => !existingTitles.includes(sample.title));
  const rows = missingSamples.map((sample) => ({ ...sample, organizationId: orgId, createdBy: profileId }));
  const created = await createPracticeScenarios(rows);

  const skillIdByName = await ensureSampleSkills(orgId, profileId);
  const scenarios = await listPracticeScenariosWithStats(orgId);
  const linked = await scenarioSkillIdsById(scenarios.map(({ scenario }) => scenario.id));

  for (const { scenario } of scenarios) {
    const skillNames = PRACTICE_SAMPLE_SCENARIO_SKILLS[scenario.title];
    if (!skillNames || linked.get(scenario.id)?.length) continue;

    const skillIds = skillNames.flatMap((name) => skillIdByName.get(name.toLowerCase()) ?? []);
    await saveScenarioSkills(scenario.id, skillIds);
  }

  return { added: created.length };
}

export async function updateManagedPracticeScenario(orgId: string, scenarioId: string, data: TPracticeScenarioUpdate) {
  assertKnownVoice(data.voiceId);

  const { skillIds, ...fields } = data;
  if (skillIds) await validateScenarioSkills(orgId, skillIds);
  const scenario = Object.keys(fields).length
    ? await updatePracticeScenario(orgId, scenarioId, fields)
    : await getPracticeScenario(orgId, scenarioId);
  if (!scenario) {
    throw new AppError('Practice scenario not found', ErrorCodes.PRACTICE_SCENARIO_NOT_FOUND, 404);
  }

  if (skillIds) await saveScenarioSkills(scenarioId, skillIds);
  const savedSkillIds = (await scenarioSkillIdsById([scenarioId])).get(scenarioId) ?? [];

  return { ...scenario, skillIds: savedSkillIds };
}

export async function deleteManagedPracticeScenario(orgId: string, scenarioId: string) {
  const deleted = await softDeletePracticeScenario(orgId, scenarioId);
  if (!deleted) {
    throw new AppError('Practice scenario not found', ErrorCodes.PRACTICE_SCENARIO_NOT_FOUND, 404);
  }

  return { id: scenarioId };
}
