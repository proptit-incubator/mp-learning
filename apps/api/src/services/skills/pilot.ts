import type { listSkillRatings } from '@cio/db/queries/skills';
import { summarizeSkillRatings } from '@cio/utils/functions/skill-level';
import type { TSkillRatingSource } from '@cio/utils/validation/skills';
import * as z from 'zod';

const ZPilot = z.record(z.uuid(), z.object({
  gradingRevisions: z.array(z.string().regex(/^[a-f0-9]{64}$/))
}));

function loadPilot() {
  try {
    return ZPilot.parse(JSON.parse(process.env.LEARNING_SKILLS_PILOT ?? '{}'));
  } catch {
    return {};
  }
}

const pilot = loadPilot();
type Rating = Awaited<ReturnType<typeof listSkillRatings>>[number];

export function summarizeLearningSkill(ratings: Rating[], orgId: string, _roleId: string | null | undefined, now = new Date()) {
  const inputs = ratings.map((rating) => ({ ...rating, source: rating.source as TSkillRatingSource }));
  const observed = summarizeSkillRatings(inputs, now);
  const revisions = new Set(pilot[orgId]?.gradingRevisions);
  const cutoff = now.getTime() - 120 * 86_400_000;
  const eligible = inputs
    .filter((rating) => rating.source === 'PRACTICE' && rating.gradingRevision && revisions.has(rating.gradingRevision)
      && rating.scenarioId && rating.practiceCallId && Date.parse(rating.createdAt) >= cutoff)
    .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
  const samples = [...new Map(eligible.reverse().map((rating) => [rating.practiceCallId, rating])).values()]
    .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))
    .slice(0, 5);
  const scenarios = new Set(samples.map((rating) => rating.scenarioId)).size;
  const qualifies = samples.length >= 3 && scenarios >= 2;
  const verifiedInputs = inputs.filter((rating) => rating.source === 'REVIEW'
    || (rating.source === 'MANAGER' && rating.comment.trim().length > 0));
  const human = summarizeSkillRatings(verifiedInputs, now);
  const practice = qualifies ? summarizeSkillRatings(samples, now).level : null;
  const level = human.level ?? practice;
  const source = human.source ?? (practice !== null ? 'PRACTICE' as const : null);

  return {
    level,
    source,
    bySource: observed.bySource,
    verified: level !== null,
    practiceEvidence: { samples: samples.length, scenarios, qualifies }
  };
}
