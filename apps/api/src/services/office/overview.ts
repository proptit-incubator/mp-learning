import {
  getOfficeProfile,
  getOfficeWorkspace,
  listOfficeCoinTransactions,
  listOfficeInventory,
  listOfficeXpEvents,
  lockOfficeProfile,
  markOfficeInventorySeen,
  updateOfficeProfile
} from '@cio/db/queries/office';
import { listOpenPracticeAssignments } from '@cio/db/queries/practice';
import { db } from '@cio/db/drizzle';
import { emptyOfficeLayout } from '@cio/utils/functions/office-workspace';
import type { TOfficePreferences } from '@cio/utils/validation/office';

import { assertOfficeEnabled } from './settings';
import { toOfficeProfileView, withOwnedPlacementsOnly } from './utils';

/** Everything the desk needs on first paint: HUD numbers, the saved layout, the inventory and desk indicators. */
export async function getOfficeOverview(organizationId: string, profileId: string) {
  await assertOfficeEnabled(organizationId);

  const [profile, workspace, inventory, assignments] = await Promise.all([
    getOfficeProfile(organizationId, profileId),
    getOfficeWorkspace(organizationId, profileId),
    listOfficeInventory(organizationId, profileId),
    listOpenPracticeAssignments(organizationId, [profileId])
  ]);

  const ownedInventoryIds = new Set(inventory.map((row) => row.id));
  const layout = withOwnedPlacementsOnly(workspace?.layout ?? emptyOfficeLayout(), ownedInventoryIds);
  const placedInventoryIds = new Set(layout.placements.map((placement) => placement.inventoryId));

  return {
    profile: toOfficeProfileView(profile),
    workspace: { revision: workspace?.revision ?? 0, layout },
    inventory: inventory.map((row) => ({
      id: row.id,
      key: row.key,
      category: row.category,
      rarity: row.rarity,
      collection: row.collection,
      zone: row.zone,
      footprint: { width: row.footprintWidth, depth: row.footprintDepth },
      variants: row.variants,
      assetKey: row.assetKey,
      acquiredVia: row.acquiredVia,
      isNew: row.isNew
    })),
    indicators: {
      newItems: inventory.filter((row) => row.isNew).length,
      unplacedItems: inventory.filter((row) => !placedInventoryIds.has(row.id)).length,
      openPracticeAssignments: assignments.length
    }
  };
}

export async function getOfficeHistory(organizationId: string, profileId: string, limit: number) {
  await assertOfficeEnabled(organizationId);

  const [xpEvents, coinTransactions] = await Promise.all([
    listOfficeXpEvents(organizationId, profileId, limit),
    listOfficeCoinTransactions(organizationId, profileId, limit)
  ]);

  return { xpEvents, coinTransactions };
}

export async function updateOfficePreferences(organizationId: string, profileId: string, input: TOfficePreferences) {
  await assertOfficeEnabled(organizationId);

  const updated = await db.transaction(async (transaction) => {
    const profile = await lockOfficeProfile(organizationId, profileId, transaction);

    return updateOfficeProfile(profile.id, { viewMode: input.viewMode }, transaction);
  });

  return toOfficeProfileView(updated);
}

/** Marks the person's current level as celebrated, so its level-up moment is shown once. */
export async function acknowledgeOfficeLevelUp(organizationId: string, profileId: string) {
  await assertOfficeEnabled(organizationId);

  const updated = await db.transaction(async (transaction) => {
    const profile = await lockOfficeProfile(organizationId, profileId, transaction);

    return updateOfficeProfile(profile.id, { celebratedLevel: profile.level }, transaction);
  });

  return toOfficeProfileView(updated);
}

export async function markOfficeInventoryAsSeen(organizationId: string, profileId: string) {
  await assertOfficeEnabled(organizationId);
  await markOfficeInventorySeen(organizationId, profileId);

  return { newItems: 0 };
}
