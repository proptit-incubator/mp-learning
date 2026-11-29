import type { TOfficeProfile } from '@cio/db/types';
import { officeLevelProgress, officeRankForLevel } from '@cio/utils/functions/office-level';
import type { OfficeLayout, OfficePlaceableItem, OfficeZoneKey } from '@cio/utils/functions/office-workspace';
import type { TOfficeViewMode } from '@cio/utils/validation/office';

interface InventoryRow {
  id: string;
  zone: string;
  footprintWidth: number;
  footprintDepth: number;
  variants: string[];
}

/** What the HUD shows for a person: level progress, rank, balance and any level-up not yet celebrated. */
export function toOfficeProfileView(profile: TOfficeProfile | null) {
  const progress = officeLevelProgress(profile?.totalXp ?? 0);
  const level = Math.max(profile?.level ?? 1, progress.level);
  const rank = officeRankForLevel(level);
  const celebratedLevel = profile?.celebratedLevel ?? 1;

  return {
    level,
    totalXp: progress.totalXp,
    xpIntoLevel: progress.xpIntoLevel,
    xpForNextLevel: progress.xpForNextLevel,
    isMaxLevel: progress.isMaxLevel,
    rankKey: rank.key,
    decorSlots: rank.decorSlots,
    coinBalance: profile?.coinBalance ?? 0,
    viewMode: (profile?.viewMode ?? 'office') as TOfficeViewMode,
    uncelebratedLevel: level > celebratedLevel ? level : null
  };
}

export function toPlaceableItems(inventory: InventoryRow[]): Map<string, OfficePlaceableItem> {
  return new Map(
    inventory.map((row) => [
      row.id,
      {
        zone: row.zone as OfficeZoneKey,
        footprint: { width: row.footprintWidth, depth: row.footprintDepth },
        variants: row.variants
      }
    ])
  );
}

/** Drops placements whose inventory row no longer exists, so a stored layout never shows something not owned. */
export function withOwnedPlacementsOnly(layout: OfficeLayout, ownedInventoryIds: ReadonlySet<string>): OfficeLayout {
  return {
    ...layout,
    placements: layout.placements.filter((placement) => ownedInventoryIds.has(placement.inventoryId))
  };
}
