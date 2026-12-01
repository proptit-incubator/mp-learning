import { describe, expect, it } from 'vitest';

import {
  isOnboardingOverdue,
  nextOnboardingItem,
  onboardingPathProgress,
  onboardingStageStatus,
  type OnboardingItemStanding
} from '../src/functions/onboarding-path';

function item(overrides: Partial<OnboardingItemStanding & { id: string }> = {}) {
  return { id: 'item', isRequired: true, isDone: false, isStarted: false, ...overrides };
}

describe('onboardingPathProgress', () => {
  it('counts only required items', () => {
    const progress = onboardingPathProgress([
      item({ isDone: true }),
      item(),
      item({ isRequired: false, isDone: true }),
      item({ isRequired: false })
    ]);

    expect(progress).toEqual({ requiredCount: 2, doneCount: 1, percent: 50, isReady: false });
  });

  it('is ready once every required item is done, whatever optional items say', () => {
    const progress = onboardingPathProgress([item({ isDone: true }), item({ isRequired: false })]);

    expect(progress.isReady).toBe(true);
    expect(progress.percent).toBe(100);
  });

  it('is never ready without required items', () => {
    expect(onboardingPathProgress([])).toEqual({ requiredCount: 0, doneCount: 0, percent: 0, isReady: false });
    expect(onboardingPathProgress([item({ isRequired: false, isDone: true })]).isReady).toBe(false);
  });

  it('rounds the percent', () => {
    expect(onboardingPathProgress([item({ isDone: true }), item(), item()]).percent).toBe(33);
  });
});

describe('onboardingStageStatus', () => {
  it('is done when required items are done even if optional ones are not', () => {
    expect(onboardingStageStatus([item({ isDone: true }), item({ isRequired: false })])).toBe('DONE');
  });

  it('judges a stage of optional items by all of them', () => {
    expect(onboardingStageStatus([item({ isRequired: false, isDone: true })])).toBe('DONE');
    expect(onboardingStageStatus([item({ isRequired: false, isStarted: true })])).toBe('IN_PROGRESS');
  });

  it('is in progress once any item is started or done', () => {
    expect(onboardingStageStatus([item({ isStarted: true }), item()])).toBe('IN_PROGRESS');
    expect(onboardingStageStatus([item({ isRequired: false, isDone: true }), item()])).toBe('IN_PROGRESS');
  });

  it('is not started when nothing is touched', () => {
    expect(onboardingStageStatus([item(), item({ isRequired: false })])).toBe('NOT_STARTED');
  });

  it('treats an empty stage as done', () => {
    expect(onboardingStageStatus([])).toBe('DONE');
  });
});

describe('nextOnboardingItem', () => {
  it('returns the first required item not done, in stage order', () => {
    const stages = [
      { items: [item({ id: 'a', isDone: true }), item({ id: 'b', isRequired: false })] },
      { items: [item({ id: 'c' }), item({ id: 'd' })] }
    ];

    expect(nextOnboardingItem(stages)?.id).toBe('c');
  });

  it('returns null when every required item is done', () => {
    expect(nextOnboardingItem([{ items: [item({ isDone: true }), item({ isRequired: false })] }])).toBeNull();
  });
});

describe('isOnboardingOverdue', () => {
  const now = new Date('2026-03-10T08:00:00Z');

  it('is overdue after the due day for someone not ready', () => {
    expect(isOnboardingOverdue('2026-03-09', false, now)).toBe(true);
  });

  it('is not overdue on the due day itself, without a due day, or once ready', () => {
    expect(isOnboardingOverdue('2026-03-10', false, now)).toBe(false);
    expect(isOnboardingOverdue(null, false, now)).toBe(false);
    expect(isOnboardingOverdue('2026-03-01', true, now)).toBe(false);
  });
});
