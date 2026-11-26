import { describe, expect, it } from 'vitest';

import { getLearningPathProgress, type LearningPathItemEvidence } from '../src/functions/learning-path-progress';

const items = [
  { id: 'assessment', position: 3, required: true },
  { id: 'foundation', position: 1, required: true },
  { id: 'reading', position: 2, required: false }
];

function getProgress(evidence: [string, LearningPathItemEvidence][] = [], sequential = true) {
  return getLearningPathProgress({ items, evidenceByItem: new Map(evidence), sequential });
}

describe('getLearningPathProgress', () => {
  it('uses the configured order and blocks later steps behind an incomplete required step', () => {
    const progress = getProgress([
      ['foundation', 'in_progress'],
      ['assessment', 'in_progress']
    ]);

    expect(progress.items.map(({ id, state }) => [id, state])).toEqual([
      ['foundation', 'in_progress'],
      ['reading', 'locked'],
      ['assessment', 'locked']
    ]);
    expect(progress.nextRequiredItemId).toBe('foundation');
    expect(progress.completed).toBe(false);
  });

  it('does not let optional work block the required assessment', () => {
    const progress = getProgress([['foundation', 'completed']]);

    expect(progress.items.map(({ state }) => state)).toEqual(['completed', 'not_started', 'not_started']);
    expect(progress.nextRequiredItemId).toBe('assessment');
    expect(progress.requiredSatisfied).toBe(1);
  });

  it('accepts an explicit waiver without treating it as a completion event', () => {
    const progress = getProgress([
      ['foundation', 'waived'],
      ['assessment', 'completed']
    ]);

    expect(progress.items[0].state).toBe('waived');
    expect(progress.completed).toBe(true);
    expect(progress.requiredSatisfied).toBe(2);
    expect(progress.requiredTotal).toBe(2);
    expect(progress.nextRequiredItemId).toBeNull();
  });

  it('preserves verified completions even if an earlier prerequisite is not met', () => {
    const progress = getProgress([['assessment', 'completed']]);

    expect(progress.items[2].state).toBe('completed');
    expect(progress.nextRequiredItemId).toBe('foundation');
    expect(progress.completed).toBe(false);
  });

  it('counts expired required courses but not expired optional courses', () => {
    const progress = getProgress([
      ['foundation', 'expired'],
      ['reading', 'expired'],
      ['assessment', 'completed']
    ]);
    expect(progress.requiredExpired).toBe(1);
    expect(progress.completed).toBe(false);
    expect(progress.nextRequiredItemId).toBe('foundation');
    expect(progress.items.map(({ state }) => state)).toEqual(['expired', 'locked', 'completed']);
  });

  it('keeps independent steps available in non-sequential plans', () => {
    expect(getProgress([], false).items.map(({ state }) => state)).toEqual([
      'not_started',
      'not_started',
      'not_started'
    ]);
  });

  it('does not mark an empty or optional-only plan completed', () => {
    expect(getLearningPathProgress({ items: [], evidenceByItem: new Map(), sequential: true }).completed).toBe(false);
    const optionalOnly = getLearningPathProgress({
      items: [{ id: 'optional', position: 1, required: false }],
      evidenceByItem: new Map([['optional', 'completed']]),
      sequential: true
    });

    expect(optionalOnly.completed).toBe(false);
    expect(optionalOnly.nextRequiredItemId).toBeNull();
  });
});
