import { and, desc, eq, ne, sql } from 'drizzle-orm';

import * as schema from '@db/schema';
import { db, type DbOrTxClient } from '@db/drizzle';
import type {
  TNewOfficeCoinTransaction,
  TNewOfficeXpEvent,
  TOfficeCoinTransaction,
  TOfficeProfile,
  TOfficeXpEvent
} from '@db/types';

function ownedBy(organizationId: string, profileId: string) {
  return and(eq(schema.officeProfile.organizationId, organizationId), eq(schema.officeProfile.profileId, profileId));
}

export async function getOfficeProfile(
  organizationId: string,
  profileId: string,
  dbClient: DbOrTxClient = db
): Promise<TOfficeProfile | null> {
  const [row] = await dbClient.select().from(schema.officeProfile).where(ownedBy(organizationId, profileId)).limit(1);

  return row ?? null;
}

/** Creates the person's game profile if it is missing, then returns it locked for the caller's transaction. */
export async function lockOfficeProfile(
  organizationId: string,
  profileId: string,
  transaction: DbOrTxClient
): Promise<TOfficeProfile> {
  await transaction.insert(schema.officeProfile).values({ organizationId, profileId }).onConflictDoNothing();

  const [row] = await transaction
    .select()
    .from(schema.officeProfile)
    .where(ownedBy(organizationId, profileId))
    .limit(1)
    .for('update');

  return row;
}

export async function updateOfficeProfile(
  id: string,
  data: Partial<
    Pick<
      TOfficeProfile,
      'totalXp' | 'level' | 'coinBalance' | 'celebratedLevel' | 'viewMode' | 'shareActivity' | 'streakFreezes'
    >
  >,
  dbClient: DbOrTxClient = db
): Promise<TOfficeProfile | null> {
  const [row] = await dbClient
    .update(schema.officeProfile)
    .set({ ...data, updatedAt: new Date().toISOString() })
    .where(eq(schema.officeProfile.id, id))
    .returning();

  return row ?? null;
}

/** Appends one EXP award. Returns null when the same award key was already paid to this person. */
export async function insertOfficeXpEvent(
  data: TNewOfficeXpEvent,
  dbClient: DbOrTxClient = db
): Promise<TOfficeXpEvent | null> {
  const [row] = await dbClient.insert(schema.officeXpEvent).values(data).onConflictDoNothing().returning();

  return row ?? null;
}

/** Appends one Coin movement. Returns null when the same idempotency key was already recorded for this person. */
export async function insertOfficeCoinTransaction(
  data: TNewOfficeCoinTransaction,
  dbClient: DbOrTxClient = db
): Promise<TOfficeCoinTransaction | null> {
  const [row] = await dbClient.insert(schema.officeCoinTransaction).values(data).onConflictDoNothing().returning();

  return row ?? null;
}

/** How many other sources already earned `rule` for this person on `businessDay`. */
export async function countOfficeAwardedSourcesOnDay(
  filter: { organizationId: string; profileId: string; rule: string; businessDay: string; excludeSourceId: string },
  dbClient: DbOrTxClient = db
): Promise<number> {
  const [row] = await dbClient
    .select({ total: sql<number>`count(distinct ${schema.officeXpEvent.sourceId})::int` })
    .from(schema.officeXpEvent)
    .where(
      and(
        eq(schema.officeXpEvent.organizationId, filter.organizationId),
        eq(schema.officeXpEvent.profileId, filter.profileId),
        eq(schema.officeXpEvent.rule, filter.rule),
        eq(schema.officeXpEvent.businessDay, filter.businessDay),
        ne(schema.officeXpEvent.sourceId, filter.excludeSourceId)
      )
    );

  return row?.total ?? 0;
}

export async function listOfficeXpEvents(
  organizationId: string,
  profileId: string,
  limit: number,
  dbClient: DbOrTxClient = db
) {
  return dbClient
    .select({
      id: schema.officeXpEvent.id,
      rule: schema.officeXpEvent.rule,
      sourceType: schema.officeXpEvent.sourceType,
      sourceId: schema.officeXpEvent.sourceId,
      xp: schema.officeXpEvent.xp,
      createdAt: schema.officeXpEvent.createdAt
    })
    .from(schema.officeXpEvent)
    .where(and(eq(schema.officeXpEvent.organizationId, organizationId), eq(schema.officeXpEvent.profileId, profileId)))
    .orderBy(desc(schema.officeXpEvent.createdAt))
    .limit(limit);
}

export async function listOfficeCoinTransactions(
  organizationId: string,
  profileId: string,
  limit: number,
  dbClient: DbOrTxClient = db
) {
  return dbClient
    .select({
      id: schema.officeCoinTransaction.id,
      amount: schema.officeCoinTransaction.amount,
      kind: schema.officeCoinTransaction.kind,
      referenceType: schema.officeCoinTransaction.referenceType,
      referenceId: schema.officeCoinTransaction.referenceId,
      createdAt: schema.officeCoinTransaction.createdAt
    })
    .from(schema.officeCoinTransaction)
    .where(
      and(
        eq(schema.officeCoinTransaction.organizationId, organizationId),
        eq(schema.officeCoinTransaction.profileId, profileId)
      )
    )
    .orderBy(desc(schema.officeCoinTransaction.createdAt))
    .limit(limit);
}

/** Ledger sums for one person, for checking the stored totals against the append-only history. */
export async function sumOfficeLedgers(organizationId: string, profileId: string, dbClient: DbOrTxClient = db) {
  const [xp] = await dbClient
    .select({ total: sql<number>`coalesce(sum(${schema.officeXpEvent.xp}), 0)::int` })
    .from(schema.officeXpEvent)
    .where(and(eq(schema.officeXpEvent.organizationId, organizationId), eq(schema.officeXpEvent.profileId, profileId)));
  const [coin] = await dbClient
    .select({ total: sql<number>`coalesce(sum(${schema.officeCoinTransaction.amount}), 0)::int` })
    .from(schema.officeCoinTransaction)
    .where(
      and(
        eq(schema.officeCoinTransaction.organizationId, organizationId),
        eq(schema.officeCoinTransaction.profileId, profileId)
      )
    );

  return { totalXp: xp?.total ?? 0, coinBalance: coin?.total ?? 0 };
}
