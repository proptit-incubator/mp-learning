import { and, count, eq, sql } from 'drizzle-orm';

import * as schema from '@db/schema';
import { db, type DbOrTxClient } from '@db/drizzle';

export type OfficeFeedRow = {
  key: string;
  kind: string;
  profileId: string;
  fullname: string;
  avatarUrl: string | null;
  at: string;
  /** The course title, the practice scenario title or the level reached, depending on the kind. */
  detail: string | null;
};

/**
 * The organization's recent learning moments, newest first: EXP events of the given rules and level-ups, from active
 * members who share their activity. Each moment carries what it was about, so the feed reads without more lookups.
 */
export async function listOfficeFeed(
  organizationId: string,
  rules: readonly string[],
  sinceIso: string,
  limit: number,
  dbClient: DbOrTxClient = db
): Promise<OfficeFeedRow[]> {
  const rows = await dbClient.execute<OfficeFeedRow>(sql`
    WITH moment AS (
      SELECT 'xp:' || x.id AS key, x.rule AS kind, x.profile_id, x.created_at AS at, x.source_type, x.source_id
      FROM ${schema.officeXpEvent} x
      WHERE x.organization_id = ${organizationId} AND x.rule IN ${rules} AND x.created_at >= ${sinceIso}
      UNION ALL
      SELECT 'lvl:' || c.id, 'LEVEL_UP', c.profile_id, c.created_at, 'level', c.reference_id
      FROM ${schema.officeCoinTransaction} c
      WHERE c.organization_id = ${organizationId} AND c.kind = 'LEVEL_UP' AND c.created_at >= ${sinceIso}
    )
    SELECT m.key, m.kind, m.profile_id AS "profileId", p.fullname, p.avatar_url AS "avatarUrl", m.at,
      CASE
        WHEN m.source_type = 'course' THEN (SELECT co.title FROM ${schema.course} co WHERE co.id::text = m.source_id)
        WHEN m.source_type = 'practice_call' THEN (
          SELECT ps.title FROM ${schema.practiceCall} pc
          JOIN ${schema.practiceScenario} ps ON ps.id = pc.scenario_id
          WHERE pc.id::text = m.source_id
        )
        WHEN m.source_type = 'level' THEN m.source_id
        ELSE NULL
      END AS detail
    FROM moment m
    JOIN ${schema.profile} p ON p.id = m.profile_id
    JOIN ${schema.organizationmember} om
      ON om.profile_id = m.profile_id AND om.organization_id = ${organizationId} AND om.status = 'ACTIVE'
    LEFT JOIN ${schema.officeProfile} op ON op.organization_id = ${organizationId} AND op.profile_id = m.profile_id
    WHERE COALESCE(op.share_activity, true)
    ORDER BY m.at DESC
    LIMIT ${limit}
  `);

  return [...rows];
}

/** Who a feed moment belongs to, when the moment exists in the organization; null otherwise. */
export async function getOfficeFeedOwner(
  organizationId: string,
  ref: { kind: 'xp' | 'lvl'; id: string },
  dbClient: DbOrTxClient = db
): Promise<string | null> {
  if (ref.kind === 'xp') {
    const [row] = await dbClient
      .select({ profileId: schema.officeXpEvent.profileId })
      .from(schema.officeXpEvent)
      .where(and(eq(schema.officeXpEvent.organizationId, organizationId), eq(schema.officeXpEvent.id, ref.id)))
      .limit(1);

    return row?.profileId ?? null;
  }

  const [row] = await dbClient
    .select({ profileId: schema.officeCoinTransaction.profileId })
    .from(schema.officeCoinTransaction)
    .where(
      and(
        eq(schema.officeCoinTransaction.organizationId, organizationId),
        eq(schema.officeCoinTransaction.id, ref.id),
        eq(schema.officeCoinTransaction.kind, 'LEVEL_UP')
      )
    )
    .limit(1);

  return row?.profileId ?? null;
}

/** The kudos given on the moments with `itemKeys`. */
export async function listOfficeKudosFor(organizationId: string, itemKeys: string[], dbClient: DbOrTxClient = db) {
  if (!itemKeys.length) return [];

  return dbClient
    .select({
      itemKey: schema.officeKudos.itemKey,
      fromProfileId: schema.officeKudos.fromProfileId,
      fromName: schema.profile.fullname,
      emoji: schema.officeKudos.emoji
    })
    .from(schema.officeKudos)
    .innerJoin(schema.profile, eq(schema.profile.id, schema.officeKudos.fromProfileId))
    .where(
      and(eq(schema.officeKudos.organizationId, organizationId), sql`${schema.officeKudos.itemKey} IN ${itemKeys}`)
    );
}

/** Gives kudos once per moment and sender; giving again changes the emoji. */
export async function upsertOfficeKudos(
  kudos: { organizationId: string; itemKey: string; fromProfileId: string; toProfileId: string; emoji: string },
  dbClient: DbOrTxClient = db
): Promise<void> {
  await dbClient
    .insert(schema.officeKudos)
    .values(kudos)
    .onConflictDoUpdate({
      target: [schema.officeKudos.organizationId, schema.officeKudos.itemKey, schema.officeKudos.fromProfileId],
      set: { emoji: kudos.emoji }
    });
}

export async function deleteOfficeKudos(
  organizationId: string,
  itemKey: string,
  fromProfileId: string,
  dbClient: DbOrTxClient = db
): Promise<void> {
  await dbClient
    .delete(schema.officeKudos)
    .where(
      and(
        eq(schema.officeKudos.organizationId, organizationId),
        eq(schema.officeKudos.itemKey, itemKey),
        eq(schema.officeKudos.fromProfileId, fromProfileId)
      )
    );
}

/** How many kudos the person received that they have not seen yet. */
export async function countUnseenOfficeKudos(
  organizationId: string,
  profileId: string,
  dbClient: DbOrTxClient = db
): Promise<number> {
  const [row] = await dbClient
    .select({ total: count() })
    .from(schema.officeKudos)
    .where(
      and(
        eq(schema.officeKudos.organizationId, organizationId),
        eq(schema.officeKudos.toProfileId, profileId),
        eq(schema.officeKudos.isSeen, false)
      )
    );

  return row?.total ?? 0;
}

export async function markOfficeKudosSeen(
  organizationId: string,
  profileId: string,
  dbClient: DbOrTxClient = db
): Promise<void> {
  await dbClient
    .update(schema.officeKudos)
    .set({ isSeen: true })
    .where(
      and(
        eq(schema.officeKudos.organizationId, organizationId),
        eq(schema.officeKudos.toProfileId, profileId),
        eq(schema.officeKudos.isSeen, false)
      )
    );
}
