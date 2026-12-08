import { ensureOfficeCatalog } from '@cio/core/services/office/catalog';
import { OFFICE_CATALOG_SEED } from '@cio/utils/constants/office-catalog';
import { db } from '@cio/db/drizzle';
import {
  getOfficeProfile,
  getOfficePurchaseByIdempotencyKey,
  getPublishedOfficeItemByKey,
  insertOfficeCoinTransaction,
  insertOfficeInventory,
  insertOfficePurchase,
  listOfficeInventory,
  listPublishedOfficeItems,
  lockOfficeProfile,
  updateOfficeProfile
} from '@cio/db/queries/office';
import type { TOfficeItem } from '@cio/db/types';
import { OFFICE_REWARD_RULE_VERSION } from '@cio/utils/functions/office-rewards';
import { isOfficeSkillItemKey } from '@cio/utils/functions/office-skill-items';
import type { TOfficePurchase } from '@cio/utils/validation/office';

import { AppError, ErrorCodes } from '@api/utils/errors';

import { assertOfficeEnabled } from './settings';

export type OfficeShopItemState = 'OWNED' | 'AVAILABLE' | 'LOCKED' | 'REWARD_ONLY' | 'SKILL_REWARD';

function shopItemState(item: TOfficeItem, isOwned: boolean, level: number): OfficeShopItemState {
  if (isOwned) return 'OWNED';
  if (isOfficeSkillItemKey(item.key)) return 'SKILL_REWARD';
  if (item.priceCoin === null) return 'REWARD_ONLY';

  return level >= item.levelRequired ? 'AVAILABLE' : 'LOCKED';
}

/** The published catalogue as one person sees it: what they own, what they can buy and what is still locked. */
/**
 * Gives an organization the built-in items added to the catalogue since MP Office was switched on for it. Returns
 * the refreshed list, or null when nothing was missing.
 */
async function addNewBuiltInItems(organizationId: string, listed: { key: string }[]) {
  const listedKeys = new Set(listed.map((item) => item.key));
  if (OFFICE_CATALOG_SEED.every((seed) => listedKeys.has(seed.key))) return null;

  await ensureOfficeCatalog(organizationId);

  return listPublishedOfficeItems(organizationId);
}

export async function listOfficeShop(organizationId: string, profileId: string) {
  await assertOfficeEnabled(organizationId);

  const [listed, inventory, profile] = await Promise.all([
    listPublishedOfficeItems(organizationId),
    listOfficeInventory(organizationId, profileId),
    getOfficeProfile(organizationId, profileId)
  ]);
  const items = (await addNewBuiltInItems(organizationId, listed)) ?? listed;
  const ownedItemIds = new Set(inventory.map((row) => row.itemId));
  const level = profile?.level ?? 1;
  const coinBalance = profile?.coinBalance ?? 0;

  return items.map((item) => ({
    key: item.key,
    category: item.category,
    rarity: item.rarity,
    collection: item.collection,
    priceCoin: item.priceCoin,
    levelRequired: item.levelRequired,
    grantedAtLevel: item.grantedAtLevel,
    zone: item.zone,
    footprint: { width: item.footprintWidth, depth: item.footprintDepth },
    variants: item.variants,
    assetKey: item.assetKey,
    state: shopItemState(item, ownedItemIds.has(item.id), level),
    coinShort: item.priceCoin === null ? 0 : Math.max(0, item.priceCoin - coinBalance)
  }));
}

/**
 * Buys one catalogue item with Coin in a single transaction: the price, level and balance are read on the server,
 * the Coin movement, purchase and inventory row commit together, and repeating the same `idempotencyKey` returns
 * the first purchase instead of charging again.
 */
export async function purchaseOfficeItem(organizationId: string, profileId: string, input: TOfficePurchase) {
  await assertOfficeEnabled(organizationId);

  return db.transaction(async (transaction) => {
    const profile = await lockOfficeProfile(organizationId, profileId, transaction);
    const earlierPurchase = await getOfficePurchaseByIdempotencyKey(
      organizationId,
      profileId,
      input.idempotencyKey,
      transaction
    );
    if (earlierPurchase) {
      const earlierItem = await getPublishedOfficeItemByKey(organizationId, input.itemKey, transaction);
      if (earlierItem?.id !== earlierPurchase.itemId) {
        throw new AppError('This purchase key was used for another item', ErrorCodes.OFFICE_ITEM_OWNED, 409);
      }

      return {
        purchaseId: earlierPurchase.id,
        itemKey: input.itemKey,
        priceCoin: earlierPurchase.priceCoin,
        coinBalance: profile.coinBalance,
        isReplay: true
      };
    }

    const item = await getPublishedOfficeItemByKey(organizationId, input.itemKey, transaction);
    if (!item) throw new AppError('Item not found', ErrorCodes.OFFICE_ITEM_NOT_FOUND, 404);
    if (item.priceCoin === null) {
      throw new AppError('This item is not sold', ErrorCodes.OFFICE_ITEM_NOT_FOR_SALE, 409);
    }

    if (profile.level < item.levelRequired) {
      throw new AppError('Office Level is too low for this item', ErrorCodes.OFFICE_ITEM_LOCKED, 403);
    }

    if (profile.coinBalance < item.priceCoin) {
      throw new AppError('Not enough Coin', ErrorCodes.OFFICE_INSUFFICIENT_COINS, 409);
    }

    const owner = { organizationId, profileId };
    const coinTransaction = await insertOfficeCoinTransaction(
      {
        ...owner,
        amount: -item.priceCoin,
        kind: 'PURCHASE',
        idempotencyKey: `purchase:${input.idempotencyKey}`,
        referenceType: 'office_item',
        referenceId: item.id,
        ruleVersion: OFFICE_REWARD_RULE_VERSION
      },
      transaction
    );
    if (!coinTransaction) {
      throw new AppError('Purchase already in progress', ErrorCodes.OFFICE_ITEM_OWNED, 409);
    }

    const purchase = await insertOfficePurchase(
      {
        ...owner,
        itemId: item.id,
        priceCoin: item.priceCoin,
        idempotencyKey: input.idempotencyKey,
        coinTransactionId: coinTransaction.id
      },
      transaction
    );
    const inventoryRow = await insertOfficeInventory(
      { ...owner, itemId: item.id, acquiredVia: 'PURCHASE', purchaseId: purchase.id },
      transaction
    );
    if (!inventoryRow) throw new AppError('Item already owned', ErrorCodes.OFFICE_ITEM_OWNED, 409);

    const coinBalance = profile.coinBalance - item.priceCoin;
    await updateOfficeProfile(profile.id, { coinBalance }, transaction);

    return { purchaseId: purchase.id, itemKey: item.key, priceCoin: item.priceCoin, coinBalance, isReplay: false };
  });
}
