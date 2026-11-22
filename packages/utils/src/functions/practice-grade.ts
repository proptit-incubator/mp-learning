import { SKILL_PRACTICE_DIFFICULTY_CAP } from './skill-level';

export type PracticeDifficulty = keyof typeof SKILL_PRACTICE_DIFFICULTY_CAP;

/** The level every assessed skill must reach for a call on a scenario of each difficulty to pass. */
export const PRACTICE_PASS_LEVEL: Record<PracticeDifficulty, number> = { EASY: 2, MEDIUM: 3, HARD: 3 };

/** A call on a scenario without skills passes at this AI score. */
export const PRACTICE_LEGACY_PASS_SCORE = 70;

const DIFFICULTY_RANK: Record<PracticeDifficulty, number> = { EASY: 0, MEDIUM: 1, HARD: 2 };

/**
 * Turns the skill levels of one call into its score and pass mark. Levels are capped by what the scenario's
 * difficulty can show; the score is how much of that cap the call reached, and the call passes when every skill
 * reaches the difficulty's pass level. Returns null for a call with no skill levels.
 */
export function gradePracticeSkills(
  levels: number[],
  difficulty: PracticeDifficulty
): { score: number; passed: boolean } | null {
  if (!levels.length) return null;

  const cap = SKILL_PRACTICE_DIFFICULTY_CAP[difficulty];
  const capped = levels.map((level) => Math.min(level, cap));
  const average = capped.reduce((sum, level) => sum + level, 0) / capped.length;

  return {
    score: Math.round((average / cap) * 100),
    passed: capped.every((level) => level >= PRACTICE_PASS_LEVEL[difficulty])
  };
}

/** The scenario difficulty that stretches someone at `level`: easy while learning, hard once proficient. */
export function practiceDifficultyForLevel(level: number | null): PracticeDifficulty {
  if (level === null || level <= 1) return 'EASY';

  return level === 2 ? 'MEDIUM' : 'HARD';
}

export interface PracticeGap {
  skillId: string;
  level: number | null;
  targetLevel: number;
}

export interface PracticeCandidate {
  id: string;
  difficulty: PracticeDifficulty;
  skillIds: string[];
}

/**
 * Picks what to practise next: for each skill below target, widest gap first, the scenario assessing it whose
 * difficulty best fits the person's level. Skips scenarios in `exclude` (already assigned or passed recently) and
 * never suggests one scenario twice.
 */
export function pickPracticeRecommendations(
  gaps: PracticeGap[],
  scenarios: PracticeCandidate[],
  exclude: ReadonlySet<string>,
  limit: number
): { scenarioId: string; skillId: string }[] {
  const picked: { scenarioId: string; skillId: string }[] = [];
  const used = new Set(exclude);
  const openGaps = gaps
    .filter((gap) => (gap.level ?? 0) < gap.targetLevel)
    .sort((a, b) => b.targetLevel - (b.level ?? 0) - (a.targetLevel - (a.level ?? 0)));

  for (const gap of openGaps) {
    if (picked.length >= limit) break;

    const wanted = DIFFICULTY_RANK[practiceDifficultyForLevel(gap.level)];
    const [best] = scenarios
      .filter((scenario) => scenario.skillIds.includes(gap.skillId) && !used.has(scenario.id))
      .sort(
        (a, b) => Math.abs(DIFFICULTY_RANK[a.difficulty] - wanted) - Math.abs(DIFFICULTY_RANK[b.difficulty] - wanted)
      );
    if (!best) continue;

    used.add(best.id);
    picked.push({ scenarioId: best.id, skillId: gap.skillId });
  }

  return picked;
}
