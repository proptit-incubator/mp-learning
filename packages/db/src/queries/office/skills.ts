import { and, asc, eq } from 'drizzle-orm';

import * as schema from '@db/schema';
import { db, type DbOrTxClient } from '@db/drizzle';
import type { TOfficeSkillAward } from '@db/types';

export async function listOfficeSkillAwards(
  organizationId: string,
  profileId: string,
  dbClient: DbOrTxClient = db
): Promise<TOfficeSkillAward[]> {
  return dbClient
    .select()
    .from(schema.officeSkillAward)
    .where(
      and(eq(schema.officeSkillAward.organizationId, organizationId), eq(schema.officeSkillAward.profileId, profileId))
    )
    .orderBy(asc(schema.officeSkillAward.createdAt));
}

/** Records that a skill earned its item. Returns null when that skill already has one for the person. */
export async function insertOfficeSkillAward(
  data: typeof schema.officeSkillAward.$inferInsert,
  dbClient: DbOrTxClient = db
): Promise<TOfficeSkillAward | null> {
  const [row] = await dbClient.insert(schema.officeSkillAward).values(data).onConflictDoNothing().returning();

  return row ?? null;
}
