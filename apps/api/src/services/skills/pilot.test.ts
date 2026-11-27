import { afterEach, describe, expect, it, vi } from 'vitest';

const organizationId = '10000000-0000-4000-8000-000000000001';
const roleId = '10000000-0000-4000-8000-000000000002';
const revision = 'a'.repeat(64);
const now = new Date('2026-11-26T00:00:00Z');

function practiceRating(id: string, scenarioId: string, level: number) {
  return {
    id,
    profileId: 'employee',
    skillId: 'skill',
    level,
    source: 'PRACTICE',
    comment: '',
    createdAt: '2026-11-20T00:00:00Z',
    practiceCallId: id,
    ratedByName: null,
    scenarioTitle: null,
    scenarioId,
    gradingRevision: revision
  };
}

async function loadPilot() {
  vi.resetModules();
  vi.stubEnv('LEARNING_SKILLS_PILOT', JSON.stringify({
    [organizationId]: { roleIds: [roleId], gradingRevisions: [revision] }
  }));
  return import('./pilot');
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('pilot skill evidence', () => {
  it('requires distinct calls across more than one scenario and excludes legacy grades', async () => {
    const { summarizeLearningSkill } = await loadPilot();
    const first = practiceRating('first', 'scenario-a', 3);
    const legacy = { ...practiceRating('legacy', 'scenario-b', 4), gradingRevision: null };
    const sameScenario = [first, first, practiceRating('second', 'scenario-a', 4), legacy];
    expect(summarizeLearningSkill(sameScenario, organizationId, roleId, now)).toMatchObject({
      level: null,
      practiceEvidence: { samples: 2, scenarios: 1, qualifies: false }
    });
    expect(summarizeLearningSkill([...sameScenario, practiceRating('third', 'scenario-b', 2)], organizationId, roleId, now))
      .toMatchObject({ level: 3, source: 'PRACTICE', verified: true });
  });

  it('uses a current human assessment with a rationale ahead of qualified AI', async () => {
    const { summarizeLearningSkill } = await loadPilot();
    const ratings = [practiceRating('first', 'scenario-a', 3), practiceRating('second', 'scenario-a', 4), practiceRating('third', 'scenario-b', 3)];
    const manager = { ...practiceRating('manager', 'scenario-b', 2), source: 'MANAGER', comment: 'Observed on shift' };
    expect(summarizeLearningSkill([...ratings, manager], organizationId, roleId, now))
      .toMatchObject({ level: 2, source: 'MANAGER', verified: true });
    expect(summarizeLearningSkill([...ratings, { ...manager, createdAt: '2025-11-20T00:00:00Z' }], organizationId, roleId, now))
      .toMatchObject({ level: 3, source: 'PRACTICE' });
  });
});
