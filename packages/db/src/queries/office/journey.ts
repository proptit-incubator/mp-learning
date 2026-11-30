import { and, asc, desc, eq, gte, isNotNull, sql } from 'drizzle-orm';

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

/** The person's latest graded practice call since `since`, with what the grader said to improve first. */
export async function getLatestOfficeCoachCall(
  organizationId: string,
  profileId: string,
  since: string,
  dbClient: DbOrTxClient = db
) {
  const [row] = await dbClient
    .select({
      callId: schema.practiceCall.id,
      scenarioId: schema.practiceCall.scenarioId,
      scenarioTitle: schema.practiceScenario.title,
      score: schema.practiceCall.score,
      passed: schema.practiceCall.passed,
      improvement: sql<string | null>`${schema.practiceCall.feedback} -> 'improvements' ->> 0`,
      endedAt: schema.practiceCall.endedAt
    })
    .from(schema.practiceCall)
    .innerJoin(schema.practiceScenario, eq(schema.practiceScenario.id, schema.practiceCall.scenarioId))
    .where(
      and(
        eq(schema.practiceCall.organizationId, organizationId),
        eq(schema.practiceCall.profileId, profileId),
        eq(schema.practiceCall.status, 'ENDED'),
        isNotNull(schema.practiceCall.score),
        gte(schema.practiceCall.endedAt, since)
      )
    )
    .orderBy(desc(schema.practiceCall.endedAt))
    .limit(1);

  return row ?? null;
}

/** Organization-wide totals of the game economy since `sinceDay`, plus what is held now. */
export async function getOfficeEconomySummary(organizationId: string, sinceDay: string, dbClient: DbOrTxClient = db) {
  const [xp] = await dbClient
    .select({
      xp: sql<number>`coalesce(sum(${schema.officeXpEvent.xp}), 0)::int`,
      learners: sql<number>`count(distinct ${schema.officeXpEvent.profileId})::int`
    })
    .from(schema.officeXpEvent)
    .where(
      and(eq(schema.officeXpEvent.organizationId, organizationId), gte(schema.officeXpEvent.businessDay, sinceDay))
    );
  const [coin] = await dbClient
    .select({
      earned: sql<number>`coalesce(sum(${schema.officeCoinTransaction.amount}) filter (where ${schema.officeCoinTransaction.amount} > 0), 0)::int`,
      spent: sql<number>`coalesce(-sum(${schema.officeCoinTransaction.amount}) filter (where ${schema.officeCoinTransaction.amount} < 0), 0)::int`
    })
    .from(schema.officeCoinTransaction)
    .where(
      and(
        eq(schema.officeCoinTransaction.organizationId, organizationId),
        gte(schema.officeCoinTransaction.createdAt, sinceDay)
      )
    );
  const [held] = await dbClient
    .select({
      players: sql<number>`count(*)::int`,
      coin: sql<number>`coalesce(sum(${schema.officeProfile.coinBalance}), 0)::int`
    })
    .from(schema.officeProfile)
    .where(eq(schema.officeProfile.organizationId, organizationId));
  const [missions] = await dbClient
    .select({
      offered: sql<number>`count(*)::int`,
      done: sql<number>`count(*) filter (where ${schema.officeDailyMission.status} = 'DONE')::int`
    })
    .from(schema.officeDailyMission)
    .where(
      and(
        eq(schema.officeDailyMission.organizationId, organizationId),
        gte(schema.officeDailyMission.businessDay, sinceDay)
      )
    );

  return {
    xpEarned: xp?.xp ?? 0,
    activeLearners: xp?.learners ?? 0,
    coinEarned: coin?.earned ?? 0,
    coinSpent: coin?.spent ?? 0,
    coinHeld: held?.coin ?? 0,
    players: held?.players ?? 0,
    missionsOffered: missions?.offered ?? 0,
    missionsDone: missions?.done ?? 0
  };
}

/**
 * People whose stored EXP or Coin differs from the sum of their ledgers. Empty when every balance in the organization
 * is explained by its history.
 */
export async function listOfficeLedgerMismatches(organizationId: string, limit = 50, dbClient: DbOrTxClient = db) {
  const xpTotal = sql<number>`coalesce((select sum(xp) from office_xp_event e where e.organization_id = ${schema.officeProfile.organizationId} and e.profile_id = ${schema.officeProfile.profileId}), 0)::int`;
  const coinTotal = sql<number>`coalesce((select sum(amount) from office_coin_transaction c where c.organization_id = ${schema.officeProfile.organizationId} and c.profile_id = ${schema.officeProfile.profileId}), 0)::int`;

  return dbClient
    .select({
      profileId: schema.officeProfile.profileId,
      fullname: schema.profile.fullname,
      storedXp: schema.officeProfile.totalXp,
      ledgerXp: xpTotal,
      storedCoin: schema.officeProfile.coinBalance,
      ledgerCoin: coinTotal
    })
    .from(schema.officeProfile)
    .innerJoin(schema.profile, eq(schema.profile.id, schema.officeProfile.profileId))
    .where(
      and(
        eq(schema.officeProfile.organizationId, organizationId),
        sql`(${schema.officeProfile.totalXp} <> ${xpTotal} or ${schema.officeProfile.coinBalance} <> ${coinTotal})`
      )
    )
    .orderBy(asc(schema.profile.fullname))
    .limit(limit);
}
