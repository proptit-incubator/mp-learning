import { and, asc, eq, gte, sql } from 'drizzle-orm';

import * as schema from '@db/schema';
import { db, type DbOrTxClient } from '@db/drizzle';

/** The days streak freezes covered for one person since `sinceDay`, oldest first. */
export async function listOfficeStreakProtections(
  organizationId: string,
  profileId: string,
  sinceDay: string,
  dbClient: DbOrTxClient = db
) {
  return dbClient
    .select({
      businessDay: schema.officeStreakProtection.businessDay,
      source: schema.officeStreakProtection.source,
      createdAt: schema.officeStreakProtection.createdAt
    })
    .from(schema.officeStreakProtection)
    .where(
      and(
        eq(schema.officeStreakProtection.organizationId, organizationId),
        eq(schema.officeStreakProtection.profileId, profileId),
        gte(schema.officeStreakProtection.businessDay, sinceDay)
      )
    )
    .orderBy(asc(schema.officeStreakProtection.businessDay));
}

/** The days streak freezes covered for several people since `sinceDay`, for streaks shown side by side. */
export async function listOfficeStreakProtectionsOf(
  organizationId: string,
  profileIds: string[],
  sinceDay: string,
  dbClient: DbOrTxClient = db
): Promise<{ profileId: string; day: string }[]> {
  if (!profileIds.length) return [];

  return dbClient
    .select({
      profileId: schema.officeStreakProtection.profileId,
      day: schema.officeStreakProtection.businessDay
    })
    .from(schema.officeStreakProtection)
    .where(
      and(
        eq(schema.officeStreakProtection.organizationId, organizationId),
        sql`${schema.officeStreakProtection.profileId} IN ${profileIds}`,
        gte(schema.officeStreakProtection.businessDay, sinceDay)
      )
    );
}

export async function insertOfficeStreakProtections(
  rows: { organizationId: string; profileId: string; businessDay: string; source: string }[],
  dbClient: DbOrTxClient = db
): Promise<void> {
  if (!rows.length) return;

  await dbClient.insert(schema.officeStreakProtection).values(rows).onConflictDoNothing();
}
