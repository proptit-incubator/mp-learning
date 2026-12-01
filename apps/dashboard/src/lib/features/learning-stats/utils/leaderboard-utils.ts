export type LeaderboardMedal = 'gold' | 'silver' | 'bronze' | 'none';

const MEDALS: LeaderboardMedal[] = ['gold', 'silver', 'bronze'];

export function leaderboardMedal(rank: number): LeaderboardMedal {
  return MEDALS[rank - 1] ?? 'none';
}

/** Up to two letters for an avatar fallback: the first letters of the first and last words of the name. */
export function leaderboardInitials(fullname: string): string {
  const words = fullname.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';

  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : '';

  return `${first}${last}`.toUpperCase();
}
