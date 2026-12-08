import { describe, expect, it } from 'vitest';

import { targetLadder } from './role-journey-utils';

const scenario = (id: string, maxLevel: number, passed = false) => ({ id, maxLevel, passed });

const SCENARIOS = [
  scenario('easy-1', 2),
  scenario('easy-2', 2),
  scenario('easy-3', 2),
  scenario('medium-1', 3),
  scenario('hard-1', 4)
];

const ids = (list: { id: string }[]) => list.map((item) => item.id);

describe('targetLadder', () => {
  it('climbs one rung per level and stops at the first scenario that proves the target', () => {
    const ladder = targetLadder({ level: null, targetLevel: 3, status: 'NONE' }, SCENARIOS);

    expect(ids(ladder).slice(0, 3)).toEqual(['easy-1', 'medium-1', 'hard-1']);
  });

  it('skips rungs below the next level to reach', () => {
    const ladder = targetLadder({ level: 2, targetLevel: 3, status: 'BELOW' }, SCENARIOS);

    expect(ids(ladder).slice(0, 2)).toEqual(['medium-1', 'hard-1']);
    expect(ids(ladder).slice(-3)).toEqual(['easy-1', 'easy-2', 'easy-3']);
  });

  it('asks for proof at the target when the level is only self-rated', () => {
    const ladder = targetLadder({ level: 3, targetLevel: 3, status: 'UNVERIFIED' }, SCENARIOS);

    expect(ladder[0]?.id).toBe('medium-1');
  });

  it('puts scenarios not passed yet first on a rung', () => {
    const ladder = targetLadder({ level: 2, targetLevel: 3, status: 'BELOW' }, [
      scenario('medium-passed', 3, true),
      scenario('medium-new', 3)
    ]);

    expect(ids(ladder)).toEqual(['medium-new', 'medium-passed']);
  });
});
