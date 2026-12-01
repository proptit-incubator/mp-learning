import { describe, expect, it } from 'vitest';

import { leaderboardInitials, leaderboardMedal } from './leaderboard-utils';

describe('leaderboardMedal', () => {
  it('gives the top three a medal', () => {
    expect([1, 2, 3, 4].map(leaderboardMedal)).toEqual(['gold', 'silver', 'bronze', 'none']);
  });
});

describe('leaderboardInitials', () => {
  it('takes the first and last word', () => {
    expect(leaderboardInitials('Nguyễn Minh An')).toBe('NA');
    expect(leaderboardInitials('  an ')).toBe('A');
    expect(leaderboardInitials('')).toBe('?');
  });
});
