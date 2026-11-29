export const OFFICE_LEVEL_CURVE_VERSION = 1;
export const OFFICE_MAX_LEVEL = 30;
export const OFFICE_LEVEL_UP_COIN_PER_LEVEL = 50;

export type OfficeRankKey = 'ROOKIE' | 'AGENT' | 'AGENT_SILVER' | 'AGENT_GOLD' | 'SENIOR' | 'MASTER';

export interface OfficeRank {
  key: OfficeRankKey;
  minLevel: number;
  maxLevel: number;
  decorSlots: number;
}

export const OFFICE_RANKS: readonly OfficeRank[] = [
  { key: 'ROOKIE', minLevel: 1, maxLevel: 5, decorSlots: 6 },
  { key: 'AGENT', minLevel: 6, maxLevel: 10, decorSlots: 10 },
  { key: 'AGENT_SILVER', minLevel: 11, maxLevel: 15, decorSlots: 14 },
  { key: 'AGENT_GOLD', minLevel: 16, maxLevel: 20, decorSlots: 18 },
  { key: 'SENIOR', minLevel: 21, maxLevel: 25, decorSlots: 22 },
  { key: 'MASTER', minLevel: 26, maxLevel: 30, decorSlots: 26 }
];

export interface OfficeLevelProgress {
  level: number;
  totalXp: number;
  xpIntoLevel: number;
  /** Null at the top level, where EXP keeps accruing without a next threshold. */
  xpForNextLevel: number | null;
  isMaxLevel: boolean;
}

function clampLevel(level: number): number {
  return Math.min(Math.max(Math.trunc(level), 1), OFFICE_MAX_LEVEL);
}

/** EXP needed to go from `level` to `level + 1`. Zero at the top level. */
export function officeXpToNextLevel(level: number): number {
  if (level >= OFFICE_MAX_LEVEL) return 0;

  return Math.round((100 * Math.pow(clampLevel(level), 1.25)) / 10) * 10;
}

/** Total EXP at which `level` begins; level 1 begins at zero. */
export function officeTotalXpForLevel(level: number): number {
  const target = clampLevel(level);
  let total = 0;

  for (let current = 1; current < target; current += 1) {
    total += officeXpToNextLevel(current);
  }

  return total;
}

export function officeLevelForXp(totalXp: number): number {
  let level = 1;
  let remaining = Math.max(0, Math.trunc(totalXp));

  while (level < OFFICE_MAX_LEVEL && remaining >= officeXpToNextLevel(level)) {
    remaining -= officeXpToNextLevel(level);
    level += 1;
  }

  return level;
}

export function officeLevelProgress(totalXp: number): OfficeLevelProgress {
  const safeTotal = Math.max(0, Math.trunc(totalXp));
  const level = officeLevelForXp(safeTotal);
  const isMaxLevel = level >= OFFICE_MAX_LEVEL;

  return {
    level,
    totalXp: safeTotal,
    xpIntoLevel: safeTotal - officeTotalXpForLevel(level),
    xpForNextLevel: isMaxLevel ? null : officeXpToNextLevel(level),
    isMaxLevel
  };
}

/** Every level newly reached when total EXP moves from `previousXp` to `nextXp`, lowest first. */
export function officeLevelsReached(previousXp: number, nextXp: number): number[] {
  const from = officeLevelForXp(previousXp);
  const to = officeLevelForXp(nextXp);
  const reached: number[] = [];

  for (let level = from + 1; level <= to; level += 1) {
    reached.push(level);
  }

  return reached;
}

export function officeLevelUpCoinReward(level: number, coinPerLevel: number = OFFICE_LEVEL_UP_COIN_PER_LEVEL): number {
  return Math.max(0, Math.trunc(coinPerLevel)) * clampLevel(level);
}

export function officeRankForLevel(level: number): OfficeRank {
  const target = clampLevel(level);

  return OFFICE_RANKS.find((rank) => target >= rank.minLevel && target <= rank.maxLevel) ?? OFFICE_RANKS[0];
}
