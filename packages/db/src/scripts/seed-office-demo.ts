import { and, eq, notInArray } from 'drizzle-orm';

import { officeRankForLevel, officeTotalXpForLevel } from '@cio/utils/functions/office-level';
import {
  OFFICE_ROTATIONS,
  OFFICE_STARTER_TEMPLATE,
  emptyOfficeLayout,
  findFreeOfficeCell,
  validateOfficeLayout,
  type OfficeLayout,
  type OfficePlaceableItem,
  type OfficePlacement,
  type OfficeZoneKey
} from '@cio/utils/functions/office-workspace';

import { db } from '../drizzle';
import { officeInventory, officeItem, officeProfile, officeWorkspace, organizationmember } from '../schema';

/**
 * Development data only: gives every member of one organization who has no MP Office items yet a level, a set of
 * items and a decorated desk, so the shared office shows desks from bare to lavish. Items are recorded as `GRANT`
 * and no EXP or Coin ledger rows are written, so these profiles do not reconcile against the ledgers.
 *
 * Usage: `pnpm --filter @cio/db db:seed:office-demo <organizationId>`
 */
const organizationId = process.argv[2]?.trim();

interface Persona {
  name: string;
  share: number;
  levels: [number, number];
  /** How much of the rank's decor slots the person fills, as a fraction. */
  fill: [number, number];
  isTidy: boolean;
}

const PERSONAS: Persona[] = [
  { name: 'bare', share: 0.14, levels: [1, 2], fill: [0, 0], isTidy: true },
  { name: 'starter', share: 0.26, levels: [1, 4], fill: [0.2, 0.6], isTidy: true },
  { name: 'messy', share: 0.2, levels: [3, 12], fill: [0.5, 1], isTidy: false },
  { name: 'regular', share: 0.22, levels: [5, 12], fill: [0.5, 0.9], isTidy: true },
  { name: 'enthusiast', share: 0.13, levels: [11, 20], fill: [0.8, 1], isTidy: true },
  { name: 'collector', share: 0.05, levels: [21, 29], fill: [1, 1], isTidy: true }
];
const RANDOM_CELL_ATTEMPTS = 40;

function randomFor(seedText: string): () => number {
  let state = [...seedText].reduce((hash, character) => (hash * 31 + character.charCodeAt(0)) >>> 0, 2166136261);

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;

    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function between(random: () => number, [low, high]: [number, number]): number {
  return low + random() * (high - low);
}

function pick<TValue>(random: () => number, values: readonly TValue[]): TValue {
  return values[Math.floor(random() * values.length)];
}

function shuffled<TValue>(random: () => number, values: TValue[]): TValue[] {
  return values
    .map((value) => ({ value, order: random() }))
    .sort((a, b) => a.order - b.order)
    .map((entry) => entry.value);
}

function personaFor(random: () => number): Persona {
  let roll = random();

  return PERSONAS.find((persona) => (roll -= persona.share) < 0) ?? PERSONAS[1];
}

type CatalogItem = typeof officeItem.$inferSelect;

function toPlaceable(item: CatalogItem): OfficePlaceableItem {
  return {
    zone: item.zone as OfficeZoneKey,
    footprint: { width: item.footprintWidth, depth: item.footprintDepth },
    variants: item.variants
  };
}

/** Adds one item to the layout: at a random free cell for an untidy desk, else at the first free one. */
function place(
  layout: OfficeLayout,
  owned: Map<string, OfficePlaceableItem>,
  inventoryId: string,
  random: () => number,
  persona: Persona,
  slotLimit: number
): void {
  const item = owned.get(inventoryId)!;
  const zone = OFFICE_STARTER_TEMPLATE.zones[item.zone];
  const variant = item.variants.length ? pick(random, item.variants) : null;
  const canRotate = item.zone !== 'wall' && !persona.isTidy;
  for (let attempt = 0; attempt < (persona.isTidy ? 0 : RANDOM_CELL_ATTEMPTS); attempt += 1) {
    const candidate: OfficePlacement = {
      inventoryId,
      zone: item.zone,
      x: Math.floor(random() * zone.columns),
      y: Math.floor(random() * zone.rows),
      rotation: canRotate ? pick(random, OFFICE_ROTATIONS) : 0,
      variant
    };
    const next = { ...layout, placements: [...layout.placements, candidate] };
    if (validateOfficeLayout(next, owned, slotLimit).length) continue;

    layout.placements.push(candidate);

    return;
  }

  const cell = findFreeOfficeCell(layout, owned, item);
  if (cell) layout.placements.push({ inventoryId, zone: item.zone, x: cell.x, y: cell.y, rotation: 0, variant });
}

async function seedMember(profileId: string, catalog: CatalogItem[]): Promise<string> {
  const random = randomFor(profileId);
  const persona = personaFor(random);
  const level = Math.round(between(random, persona.levels));
  const slotLimit = officeRankForLevel(level).decorSlots;
  const wanted = Math.round(slotLimit * between(random, persona.fill));
  const eligible = catalog.filter((item) =>
    item.priceCoin === null ? (item.grantedAtLevel ?? 99) <= level : item.levelRequired <= level
  );
  const chosen = shuffled(random, eligible).slice(0, wanted);

  await db.transaction(async (transaction) => {
    await transaction
      .insert(officeProfile)
      .values({
        organizationId: organizationId!,
        profileId,
        totalXp: officeTotalXpForLevel(level) + Math.floor(random() * 80),
        level,
        celebratedLevel: level,
        coinBalance: Math.floor(random() * 400)
      })
      .onConflictDoNothing();
    if (!chosen.length) return;

    const rows = await transaction
      .insert(officeInventory)
      .values(
        chosen.map((item) => ({
          organizationId: organizationId!,
          profileId,
          itemId: item.id,
          acquiredVia: 'GRANT',
          isNew: false
        }))
      )
      .returning({ id: officeInventory.id, itemId: officeInventory.itemId });
    const owned = new Map(
      rows.map((row) => [row.id, toPlaceable(chosen.find((item) => item.id === row.itemId)!)] as const)
    );
    const layout = emptyOfficeLayout();
    for (const row of rows) place(layout, owned, row.id, random, persona, slotLimit);

    await transaction
      .insert(officeWorkspace)
      .values({ organizationId: organizationId!, profileId, layout })
      .onConflictDoUpdate({
        target: [officeWorkspace.organizationId, officeWorkspace.profileId],
        set: { layout }
      });
  });

  return persona.name;
}

async function main() {
  if (!organizationId) throw new Error('Pass the organization id: db:seed:office-demo <organizationId>');

  const catalog = await db
    .select()
    .from(officeItem)
    .where(and(eq(officeItem.organizationId, organizationId), eq(officeItem.isPublished, true)));
  if (!catalog.length) throw new Error('This organization has no MP Office catalogue; switch MP Office on first');

  const decorated = await db
    .selectDistinct({ profileId: officeInventory.profileId })
    .from(officeInventory)
    .where(eq(officeInventory.organizationId, organizationId));
  const members = await db
    .select({ profileId: organizationmember.profileId })
    .from(organizationmember)
    .where(
      and(
        eq(organizationmember.organizationId, organizationId),
        eq(organizationmember.status, 'ACTIVE'),
        decorated.length
          ? notInArray(
              organizationmember.profileId,
              decorated.map((row) => row.profileId)
            )
          : undefined
      )
    );

  const tally = new Map<string, number>();
  for (const member of members) {
    if (!member.profileId) continue;

    const persona = await seedMember(member.profileId, catalog);
    tally.set(persona, (tally.get(persona) ?? 0) + 1);
  }

  console.log(`Decorated ${members.length} desks:`, Object.fromEntries(tally));
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
