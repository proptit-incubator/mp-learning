/** The learning moments the office feed shows; everyday lesson completions are left out so the feed stays meaningful. */
export const OFFICE_FEED_KINDS = ['COURSE_COMPLETED', 'PRACTICE_PASSED', 'DAILY_PLAN_COMPLETED', 'LEVEL_UP'] as const;
export type OfficeFeedKind = (typeof OFFICE_FEED_KINDS)[number];

/** How far back the feed reaches, and how many moments it shows. */
export const OFFICE_FEED_DAYS = 7;
export const OFFICE_FEED_LIMIT = 40;

/** The kinds of kudos colleagues can give. Kudos are recognition only and never pay EXP or Coin. */
export const OFFICE_KUDOS_EMOJIS = ['clap', 'fire', 'heart', 'star'] as const;
export type OfficeKudosEmoji = (typeof OFFICE_KUDOS_EMOJIS)[number];

/**
 * A feed moment's key: `xp:<xp event id>` for a moment that earned EXP, `lvl:<coin transaction id>` for a level-up.
 * Kudos are stored against it.
 */
export function parseOfficeFeedKey(key: string): { kind: 'xp' | 'lvl'; id: string } | null {
  const match = /^(xp|lvl):([0-9a-f-]{36})$/.exec(key);

  return match ? { kind: match[1] as 'xp' | 'lvl', id: match[2] } : null;
}
