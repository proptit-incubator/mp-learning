import { and, asc, desc, eq, gte, isNotNull, sql } from 'drizzle-orm';

import * as schema from '@db/schema';
import { businessDayStartSql } from '@db/queries/learning-stats/activity';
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

/**
 * Stores one person's plan for one day, unless a plan for that day already exists. Two requests racing to plan the
 * same day are serialized, so the stored day is always exactly one of the plans and never a mix of both.
 */
export async function insertOfficeDailyMissions(missions: TNewOfficeDailyMission[], dbClient: DbOrTxClient = db) {
  const [first] = missions;
  if (!first) return;

  await dbClient.transaction(async (transaction) => {
    await transaction.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`office-plan:${first.organizationId}:${first.profileId}:${first.businessDay}`}))`
    );
    const [existing] = await transaction
      .select({ id: schema.officeDailyMission.id })
      .from(schema.officeDailyMission)
      .where(missionsOf(first.organizationId, first.profileId, first.businessDay))
      .limit(1);
    if (existing) return;

    await transaction.insert(schema.officeDailyMission).values(missions).onConflictDoNothing();
  });
}

/** The lessons for which the person has already been paid a completion reward. */
export async function listOfficeRewardedLessonIds(
  organizationId: string,
  profileId: string,
  dbClient: DbOrTxClient = db
): Promise<Set<string>> {
  const rows = await dbClient
    .select({ sourceId: schema.officeXpEvent.sourceId })
    .from(schema.officeXpEvent)
    .where(
      and(
        eq(schema.officeXpEvent.organizationId, organizationId),
        eq(schema.officeXpEvent.profileId, profileId),
        eq(schema.officeXpEvent.rule, 'LESSON_COMPLETED')
      )
    );

  return new Set(rows.map((row) => row.sourceId));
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
        sql`${schema.officeCoinTransaction.createdAt} >= ${businessDayStartSql(sinceDay)}`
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
