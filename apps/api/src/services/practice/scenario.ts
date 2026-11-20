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
import { PRACTICE_SAMPLE_SCENARIOS } from './sample-scenarios';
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

/** Adds the starter scenarios the organization does not have yet and returns how many were added. */
export async function addSamplePracticeScenarios(orgId: string, profileId: string) {
  const existingTitles = await listPracticeScenarioTitles(orgId);
  const missingSamples = PRACTICE_SAMPLE_SCENARIOS.filter((sample) => !existingTitles.includes(sample.title));
  const rows = missingSamples.map((sample) => ({ ...sample, organizationId: orgId, createdBy: profileId }));
  const created = await createPracticeScenarios(rows);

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
