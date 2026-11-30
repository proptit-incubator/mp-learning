import { and, asc, eq, gte } from 'drizzle-orm';

import * as schema from '@db/schema';
import { db, type DbOrTxClient } from '@db/drizzle';
import type { TNewOfficeDailyMission, TOfficeDailyMission } from '@db/types';

function missionsOf(organizationId: string, profileId: string, businessDay: string) {
  return and(
    eq(schema.officeDailyMission.organizationId, organizationId),
    eq(schema.officeDailyMission.profileId, profileId),
    eq(schema.officeDailyMission.businessDay, businessDay)
  );
}

export async function listOfficeDailyMissions(
  organizationId: string,
  profileId: string,
  businessDay: string,
  dbClient: DbOrTxClient = db
): Promise<TOfficeDailyMission[]> {
  return dbClient
    .select()
    .from(schema.officeDailyMission)
    .where(missionsOf(organizationId, profileId, businessDay))
    .orderBy(asc(schema.officeDailyMission.slot));
}

/** Stores a day's plan. Slots that already exist are left as they are, so two requests cannot fork the plan. */
export async function insertOfficeDailyMissions(
  missions: TNewOfficeDailyMission[],
  dbClient: DbOrTxClient = db
): Promise<void> {
  if (!missions.length) return;

  await dbClient.insert(schema.officeDailyMission).values(missions).onConflictDoNothing();
}

/** Marks an open mission done. Returns null when it was already done, so its reward is offered only once. */
export async function completeOfficeDailyMission(
  missionId: string,
  completedAt: string,
  dbClient: DbOrTxClient = db
): Promise<TOfficeDailyMission | null> {
  const [row] = await dbClient
    .update(schema.officeDailyMission)
    .set({ status: 'DONE', completedAt })
    .where(and(eq(schema.officeDailyMission.id, missionId), eq(schema.officeDailyMission.status, 'OPEN')))
    .returning();

  return row ?? null;
}

/** The business days, from `sinceDay` on, on which the person earned EXP for real learning. */
export async function listOfficeLearningDays(
  organizationId: string,
  profileId: string,
  sinceDay: string,
  dbClient: DbOrTxClient = db
): Promise<string[]> {
  const rows = await dbClient
    .selectDistinct({ businessDay: schema.officeXpEvent.businessDay })
    .from(schema.officeXpEvent)
    .where(
      and(
        eq(schema.officeXpEvent.organizationId, organizationId),
        eq(schema.officeXpEvent.profileId, profileId),
        gte(schema.officeXpEvent.businessDay, sinceDay)
      )
    );

  return rows.map((row) => row.businessDay);
}
