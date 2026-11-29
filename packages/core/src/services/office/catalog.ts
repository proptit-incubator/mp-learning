import type { DbOrTxClient } from '@cio/db/drizzle';
import { insertMissingOfficeItems } from '@cio/db/queries/office';
import { OFFICE_CATALOG_SEED } from '@cio/utils/constants/office-catalog';

export const OFFICE_BUILT_IN_ASSET_LICENSE = 'MPT-original';

/** Adds the built-in catalogue items an organization is missing. Items it already has are left as they are. */
export async function ensureOfficeCatalog(organizationId: string, dbClient?: DbOrTxClient): Promise<void> {
  const items = OFFICE_CATALOG_SEED.map((item) => ({
    organizationId,
    key: item.key,
    category: item.category,
    rarity: item.rarity,
    collection: item.collection,
    priceCoin: item.priceCoin,
    levelRequired: item.levelRequired,
    grantedAtLevel: item.grantedAtLevel,
    zone: item.zone,
    footprintWidth: item.footprint.width,
    footprintDepth: item.footprint.depth,
    variants: [...item.variants],
    assetKey: item.key,
    assetLicense: OFFICE_BUILT_IN_ASSET_LICENSE
  }));

  await insertMissingOfficeItems(items, dbClient);
}
