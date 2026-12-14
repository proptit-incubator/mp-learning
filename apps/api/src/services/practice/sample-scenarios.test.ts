import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ZPracticeScenarioCreate } from '@cio/utils/validation/practice';
import { ZSkillCreate } from '@cio/utils/validation/skills';

const listPracticeScenarioTitles = vi.fn(async (): Promise<string[]> => []);
const createPracticeScenarios = vi.fn(async (rows: unknown[]) => rows);
const listPracticeScenariosWithStats = vi.fn(async (): Promise<unknown[]> => []);
const listSkills = vi.fn(async (): Promise<Array<{ id: string; name: string }>> => []);
const insertSkill = vi.fn(async (_orgId: string, _profileId: string, skill: { name: string }) => ({
  id: `id:${skill.name}`,
  name: skill.name
}));
const listScenarioSkillIds = vi.fn(async () => new Map<string, string[]>());
const replaceScenarioSkills = vi.fn(async () => undefined);

vi.mock('@cio/db/queries/practice', () => ({
  listPracticeScenarioTitles,
  createPracticeScenarios,
  listPracticeScenariosWithStats
}));
const ensureSkillCategories = vi.fn(
  async (_orgId: string, names: string[]) => new Map(names.map((name) => [name.toLowerCase(), `category:${name}`]))
);

vi.mock('@cio/db/queries/skills', () => ({
  listSkills,
  insertSkill,
  ensureSkillCategories,
  listScenarioSkillIds,
  replaceScenarioSkills
}));

const { PRACTICE_SAMPLE_SCENARIOS } = await import('./sample-scenarios');
const { PRACTICE_SAMPLE_SCENARIO_SKILLS, PRACTICE_SAMPLE_SKILLS } = await import('./sample-skills');
const { addSamplePracticeScenarios } = await import('./scenario');
const { TTS_VOICES } = await import('./voice/tts-stream');

describe('practice sample scenarios', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('are valid scenarios with known voices and distinct titles', () => {
    const titles = PRACTICE_SAMPLE_SCENARIOS.map((sample) => sample.title);

    expect(new Set(titles).size).toBe(PRACTICE_SAMPLE_SCENARIOS.length);

    for (const sample of PRACTICE_SAMPLE_SCENARIOS) {
      expect(ZPracticeScenarioCreate.safeParse(sample).success).toBe(true);
      expect(TTS_VOICES).toContain(sample.voiceId);
    }
  });

  it('grades every sample scenario on valid starter skills', () => {
    const skillNames = new Set(PRACTICE_SAMPLE_SKILLS.map((skill) => skill.name));

    for (const skill of PRACTICE_SAMPLE_SKILLS) {
      expect(ZSkillCreate.safeParse(skill).success).toBe(true);
      expect(skill.levelDescriptors.every((descriptor) => descriptor.trim())).toBe(true);
    }

    for (const sample of PRACTICE_SAMPLE_SCENARIOS) {
      const names = PRACTICE_SAMPLE_SCENARIO_SKILLS[sample.title];
      expect(names?.length, sample.title).toBeGreaterThan(0);
      expect(names.every((name) => skillNames.has(name))).toBe(true);
    }
  });

  it('adds only the samples the organization does not have yet', async () => {
    listPracticeScenarioTitles.mockResolvedValueOnce([PRACTICE_SAMPLE_SCENARIOS[0].title]);

    const result = await addSamplePracticeScenarios('org-1', 'profile-1');

    expect(result.added).toBe(PRACTICE_SAMPLE_SCENARIOS.length - 1);
    const insertedRows = createPracticeScenarios.mock.calls[0][0] as Array<{ title: string; organizationId: string }>;
    expect(insertedRows.map((row) => row.title)).not.toContain(PRACTICE_SAMPLE_SCENARIOS[0].title);
    expect(insertedRows.every((row) => row.organizationId === 'org-1')).toBe(true);
  });

  it('creates missing starter skills and links sample scenarios that have none', async () => {
    const [existingSkill] = PRACTICE_SAMPLE_SKILLS;
    const [linkedSample, unlinkedSample] = PRACTICE_SAMPLE_SCENARIOS;
    listSkills.mockResolvedValueOnce([{ id: 'existing', name: existingSkill.name.toUpperCase() }]);
    listPracticeScenariosWithStats.mockResolvedValueOnce([
      { scenario: { id: 'linked', title: linkedSample.title } },
      { scenario: { id: 'unlinked', title: unlinkedSample.title } },
      { scenario: { id: 'custom', title: 'Tình huống tự soạn' } }
    ]);
    listScenarioSkillIds.mockResolvedValueOnce(new Map([['linked', ['some-skill']]]));

    await addSamplePracticeScenarios('org-1', 'profile-1');

    expect(insertSkill).toHaveBeenCalledTimes(PRACTICE_SAMPLE_SKILLS.length - 1);
    expect(replaceScenarioSkills).toHaveBeenCalledTimes(1);
    const [scenarioId, skillIds] = replaceScenarioSkills.mock.calls[0] as unknown as [string, string[]];
    expect(scenarioId).toBe('unlinked');
    expect(skillIds).toHaveLength(PRACTICE_SAMPLE_SCENARIO_SKILLS[unlinkedSample.title].length);
  });
});
