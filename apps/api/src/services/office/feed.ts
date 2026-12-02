import { db } from '@cio/db/drizzle';
import {
  countUnseenOfficeKudos,
  deleteOfficeKudos,
  getOfficeFeedOwner,
  getOfficeProfile,
  listOfficeFeed,
  listOfficeKudosFor,
  lockOfficeProfile,
  markOfficeKudosSeen,
  updateOfficeProfile,
  upsertOfficeKudos
} from '@cio/db/queries/office';
import {
  OFFICE_FEED_DAYS,
  OFFICE_FEED_KINDS,
  OFFICE_FEED_LIMIT,
  OFFICE_KUDOS_EMOJIS,
  parseOfficeFeedKey
} from '@cio/utils/functions/office-feed';
import type { TOfficeFeedPreferences, TOfficeKudos } from '@cio/utils/validation/office';

import { AppError, ErrorCodes } from '@api/utils/errors';

import { assertOfficeEnabled } from './settings';

const DAY_MS = 86_400_000;

/**
 * The office feed: the organization's learning moments of the past week, each with its kudos, plus how many kudos
 * the person has not seen yet and whether they share their own moments.
 */
export async function getOfficeFeed(organizationId: string, profileId: string) {
  await assertOfficeEnabled(organizationId);

  const since = new Date(Date.now() - OFFICE_FEED_DAYS * DAY_MS).toISOString();
  const rules = OFFICE_FEED_KINDS.filter((kind) => kind !== 'LEVEL_UP');
  const [moments, unseenKudos, profile] = await Promise.all([
    listOfficeFeed(organizationId, rules, since, OFFICE_FEED_LIMIT),
    countUnseenOfficeKudos(organizationId, profileId),
    getOfficeProfile(organizationId, profileId)
  ]);
  const kudos = await listOfficeKudosFor(
    organizationId,
    moments.map((moment) => moment.key)
  );

  return {
    unseenKudos,
    shareActivity: profile?.shareActivity ?? true,
    items: moments.map((moment) => {
      const given = kudos.filter((row) => row.itemKey === moment.key);

      return {
        key: moment.key,
        kind: moment.kind,
        profileId: moment.profileId,
        fullname: moment.fullname,
        avatarUrl: moment.avatarUrl,
        at: moment.at,
        detail: moment.detail,
        isMine: moment.profileId === profileId,
        kudos: {
          total: given.length,
          byEmoji: Object.fromEntries(
            OFFICE_KUDOS_EMOJIS.map((emoji) => [emoji, given.filter((row) => row.emoji === emoji).length])
          ),
          from: given.slice(0, 5).map((row) => row.fromName),
          mine: given.find((row) => row.fromProfileId === profileId)?.emoji ?? null
        }
      };
    })
  };
}

/** Gives kudos to a colleague's moment, or changes the emoji given. Nobody can give kudos to their own moment. */
export async function giveOfficeKudos(organizationId: string, profileId: string, input: TOfficeKudos) {
  await assertOfficeEnabled(organizationId);

  const ref = parseOfficeFeedKey(input.itemKey);
  const ownerId = ref ? await getOfficeFeedOwner(organizationId, ref) : null;
  if (!ownerId) throw new AppError('This moment is not in the office feed', ErrorCodes.NOT_FOUND, 404);
  if (ownerId === profileId) throw new AppError('You cannot give kudos to yourself', ErrorCodes.VALIDATION_ERROR, 400);

  await upsertOfficeKudos({
    organizationId,
    itemKey: input.itemKey,
    fromProfileId: profileId,
    toProfileId: ownerId,
    emoji: input.emoji
  });

  return getOfficeFeed(organizationId, profileId);
}

export async function takeBackOfficeKudos(organizationId: string, profileId: string, itemKey: string) {
  await assertOfficeEnabled(organizationId);
  await deleteOfficeKudos(organizationId, itemKey, profileId);

  return getOfficeFeed(organizationId, profileId);
}

export async function markOfficeKudosAsSeen(organizationId: string, profileId: string) {
  await assertOfficeEnabled(organizationId);
  await markOfficeKudosSeen(organizationId, profileId);

  return { unseenKudos: 0 };
}

/** Shows or hides the person's own learning moments in the office feed. */
export async function updateOfficeFeedPreferences(
  organizationId: string,
  profileId: string,
  input: TOfficeFeedPreferences
) {
  await assertOfficeEnabled(organizationId);
  await db.transaction(async (transaction) => {
    const profile = await lockOfficeProfile(organizationId, profileId, transaction);
    await updateOfficeProfile(profile.id, { shareActivity: input.shareActivity }, transaction);
  });

  return getOfficeFeed(organizationId, profileId);
}
