import { listOfficeColleagues, listOfficeInventoryOfProfiles } from '@cio/db/queries/office';
import { officeLevelProgress, officeRankForLevel } from '@cio/utils/functions/office-level';
import { emptyOfficeLayout } from '@cio/utils/functions/office-workspace';

import { assertOfficeEnabled } from './settings';
import { withOwnedPlacementsOnly } from './utils';

export const OFFICE_COLLEAGUE_LIMIT = 480;

/**
 * Everyone who shares the office with the signed-in person, in seat order, with the desk each of them decorated.
 * It exposes a name, a level, a rank and the placed items only: no balance, history, email or learning record.
 */
export async function getOfficeColleagues(organizationId: string, viewerProfileId: string) {
  await assertOfficeEnabled(organizationId);

  const seated = await listOfficeColleagues(organizationId, OFFICE_COLLEAGUE_LIMIT);
  const isViewerSeated = seated.some((member) => member.profileId === viewerProfileId);
  const members = isViewerSeated
    ? seated
    : [...seated, ...(await listOfficeColleagues(organizationId, 1, viewerProfileId))];
  const inventory = await listOfficeInventoryOfProfiles(
    organizationId,
    members.flatMap((member) => (member.layout?.placements.length ? [member.profileId] : []))
  );

  return members.map((member, seat) => {
    const owned = inventory.filter((row) => row.profileId === member.profileId);
    const layout = withOwnedPlacementsOnly(member.layout ?? emptyOfficeLayout(), new Set(owned.map((row) => row.id)));
    const placedIds = new Set(layout.placements.map((placement) => placement.inventoryId));
    const progress = officeLevelProgress(member.totalXp ?? 0);
    const level = Math.max(member.level ?? 1, progress.level);

    return {
      profileId: member.profileId,
      seat,
      isMe: member.profileId === viewerProfileId,
      fullname: member.fullname,
      avatarUrl: member.avatarUrl,
      level,
      totalXp: progress.totalXp,
      rankKey: officeRankForLevel(level).key,
      layout,
      items: owned
        .filter((row) => placedIds.has(row.id))
        .map((row) => ({
          id: row.id,
          key: row.key,
          rarity: row.rarity,
          zone: row.zone,
          footprint: { width: row.footprintWidth, depth: row.footprintDepth },
          variants: row.variants,
          assetKey: row.assetKey
        }))
    };
  });
}
