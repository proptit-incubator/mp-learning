import { and, asc, eq, inArray } from 'drizzle-orm';

import * as schema from '@db/schema';
import { db, type DbOrTxClient } from '@db/drizzle';

/**
 * Active members of an organization in seat order, each with their office level and saved layout if they have one.
 * The order follows when a person joined the organization, so everyone sees the same person in the same seat.
 */
export async function listOfficeColleagues(
  organizationId: string,
  limit: number,
  onlyProfileId?: string,
  dbClient: DbOrTxClient = db
) {
  return dbClient
    .select({
      profileId: schema.profile.id,
      fullname: schema.profile.fullname,
      avatarUrl: schema.profile.avatarUrl,
      totalXp: schema.officeProfile.totalXp,
      level: schema.officeProfile.level,
      layout: schema.officeWorkspace.layout
    })
    .from(schema.organizationmember)
    .innerJoin(schema.profile, eq(schema.profile.id, schema.organizationmember.profileId))
    .leftJoin(
      schema.officeProfile,
      and(
        eq(schema.officeProfile.organizationId, organizationId),
        eq(schema.officeProfile.profileId, schema.organizationmember.profileId)
      )
    )
    .leftJoin(
      schema.officeWorkspace,
      and(
        eq(schema.officeWorkspace.organizationId, organizationId),
        eq(schema.officeWorkspace.profileId, schema.organizationmember.profileId)
      )
    )
    .where(
      and(
        eq(schema.organizationmember.organizationId, organizationId),
        eq(schema.organizationmember.status, 'ACTIVE'),
        onlyProfileId ? eq(schema.organizationmember.profileId, onlyProfileId) : undefined
      )
    )
    .orderBy(asc(schema.organizationmember.id))
    .limit(limit);
}

/** The display name of an active member of the organization, or null when the person is not one. */
export async function getOfficeMemberName(
  organizationId: string,
  profileId: string,
  dbClient: DbOrTxClient = db
): Promise<string | null> {
  const [row] = await dbClient
    .select({ fullname: schema.profile.fullname })
    .from(schema.organizationmember)
    .innerJoin(schema.profile, eq(schema.profile.id, schema.organizationmember.profileId))
    .where(
      and(
        eq(schema.organizationmember.organizationId, organizationId),
        eq(schema.organizationmember.profileId, profileId),
        eq(schema.organizationmember.status, 'ACTIVE')
      )
    )
    .limit(1);

  return row?.fullname ?? null;
}

/** The items owned by several people at once, with what a scene needs to draw each of them. */
export async function listOfficeInventoryOfProfiles(
  organizationId: string,
  profileIds: string[],
  dbClient: DbOrTxClient = db
) {
  if (!profileIds.length) return [];

  return dbClient
    .select({
      id: schema.officeInventory.id,
      profileId: schema.officeInventory.profileId,
      key: schema.officeItem.key,
      rarity: schema.officeItem.rarity,
      zone: schema.officeItem.zone,
      footprintWidth: schema.officeItem.footprintWidth,
      footprintDepth: schema.officeItem.footprintDepth,
      variants: schema.officeItem.variants,
      assetKey: schema.officeItem.assetKey
    })
    .from(schema.officeInventory)
    .innerJoin(schema.officeItem, eq(schema.officeItem.id, schema.officeInventory.itemId))
    .where(
      and(
        eq(schema.officeInventory.organizationId, organizationId),
        inArray(schema.officeInventory.profileId, profileIds)
      )
    );
}
