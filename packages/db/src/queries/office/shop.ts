import { and, asc, eq, inArray } from 'drizzle-orm';

import * as schema from '@db/schema';
import { db, type DbOrTxClient } from '@db/drizzle';
import type { TNewOfficeItem, TOfficeInventory, TOfficeItem, TOfficePurchase } from '@db/types';

/** Adds catalogue items that the organization does not have yet; existing rows keep whatever an admin changed. */
export async function insertMissingOfficeItems(items: TNewOfficeItem[], dbClient: DbOrTxClient = db): Promise<void> {
  if (!items.length) return;

  await dbClient
    .insert(schema.officeItem)
    .values(items)
    .onConflictDoNothing({ target: [schema.officeItem.organizationId, schema.officeItem.key] });
}

export async function listPublishedOfficeItems(
  organizationId: string,
  dbClient: DbOrTxClient = db
): Promise<TOfficeItem[]> {
  return dbClient
    .select()
    .from(schema.officeItem)
    .where(and(eq(schema.officeItem.organizationId, organizationId), eq(schema.officeItem.isPublished, true)))
    .orderBy(asc(schema.officeItem.levelRequired), asc(schema.officeItem.priceCoin), asc(schema.officeItem.key));
}

export async function getPublishedOfficeItemByKey(
  organizationId: string,
  key: string,
  dbClient: DbOrTxClient = db
): Promise<TOfficeItem | null> {
  const [row] = await dbClient
    .select()
    .from(schema.officeItem)
    .where(
      and(
        eq(schema.officeItem.organizationId, organizationId),
        eq(schema.officeItem.key, key),
        eq(schema.officeItem.isPublished, true)
      )
    )
    .limit(1);

  return row ?? null;
}

export async function listOfficeItemsGrantedAtLevels(
  organizationId: string,
  levels: number[],
  dbClient: DbOrTxClient = db
): Promise<TOfficeItem[]> {
  if (!levels.length) return [];

  return dbClient
    .select()
    .from(schema.officeItem)
    .where(
      and(
        eq(schema.officeItem.organizationId, organizationId),
        eq(schema.officeItem.isPublished, true),
        inArray(schema.officeItem.grantedAtLevel, levels)
      )
    );
}

export async function getOfficePurchaseByIdempotencyKey(
  organizationId: string,
  profileId: string,
  idempotencyKey: string,
  dbClient: DbOrTxClient = db
): Promise<TOfficePurchase | null> {
  const [row] = await dbClient
    .select()
    .from(schema.officePurchase)
    .where(
      and(
        eq(schema.officePurchase.organizationId, organizationId),
        eq(schema.officePurchase.profileId, profileId),
        eq(schema.officePurchase.idempotencyKey, idempotencyKey)
      )
    )
    .limit(1);

  return row ?? null;
}

export async function insertOfficePurchase(
  data: typeof schema.officePurchase.$inferInsert,
  dbClient: DbOrTxClient = db
): Promise<TOfficePurchase> {
  const [row] = await dbClient.insert(schema.officePurchase).values(data).returning();

  return row;
}

/** Puts an item in a person's inventory. Returns null when they already own it. */
export async function insertOfficeInventory(
  data: typeof schema.officeInventory.$inferInsert,
  dbClient: DbOrTxClient = db
): Promise<TOfficeInventory | null> {
  const [row] = await dbClient.insert(schema.officeInventory).values(data).onConflictDoNothing().returning();

  return row ?? null;
}

export async function listOfficeInventory(organizationId: string, profileId: string, dbClient: DbOrTxClient = db) {
  return dbClient
    .select({
      id: schema.officeInventory.id,
      itemId: schema.officeInventory.itemId,
      acquiredVia: schema.officeInventory.acquiredVia,
      isNew: schema.officeInventory.isNew,
      acquiredAt: schema.officeInventory.acquiredAt,
      key: schema.officeItem.key,
      category: schema.officeItem.category,
      rarity: schema.officeItem.rarity,
      collection: schema.officeItem.collection,
      zone: schema.officeItem.zone,
      footprintWidth: schema.officeItem.footprintWidth,
      footprintDepth: schema.officeItem.footprintDepth,
      variants: schema.officeItem.variants,
      assetKey: schema.officeItem.assetKey
    })
    .from(schema.officeInventory)
    .innerJoin(schema.officeItem, eq(schema.officeItem.id, schema.officeInventory.itemId))
    .where(
      and(eq(schema.officeInventory.organizationId, organizationId), eq(schema.officeInventory.profileId, profileId))
    )
    .orderBy(asc(schema.officeInventory.acquiredAt));
}

export async function markOfficeInventorySeen(
  organizationId: string,
  profileId: string,
  dbClient: DbOrTxClient = db
): Promise<void> {
  await dbClient
    .update(schema.officeInventory)
    .set({ isNew: false })
    .where(
      and(
        eq(schema.officeInventory.organizationId, organizationId),
        eq(schema.officeInventory.profileId, profileId),
        eq(schema.officeInventory.isNew, true)
      )
    );
}
