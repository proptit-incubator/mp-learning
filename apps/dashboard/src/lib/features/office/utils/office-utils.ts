import type { OfficeLiveEmote } from '@cio/utils/functions/office-live';
import {
  OFFICE_STARTER_TEMPLATE,
  findFreeOfficeCell,
  findOfficeTemplate,
  validateOfficeLayout,
  type OfficeLayout,
  type OfficePlaceableItem,
  type OfficePlacement,
  type OfficeRotation,
  type OfficeTemplate,
  type OfficeZoneKey
} from '@cio/utils/functions/office-workspace';

import type { OfficeIndicators, OfficeInventoryItem, OfficeMission } from './types';

export const OFFICE_HOTSPOTS = [
  {
    key: 'monitor',
    href: '/lms/mylearning',
    labelKey: 'office.hotspots.monitor',
    hintKey: 'office.hotspots.monitor_hint'
  },
  {
    key: 'headset',
    href: '/lms/practice',
    labelKey: 'office.hotspots.headset',
    hintKey: 'office.hotspots.headset_hint'
  },
  { key: 'pinboard', href: '/lms', labelKey: 'office.hotspots.pinboard', hintKey: 'office.hotspots.pinboard_hint' },
  {
    key: 'bookshelf',
    href: null,
    labelKey: 'office.hotspots.bookshelf',
    hintKey: 'office.hotspots.bookshelf_hint'
  },
  {
    key: 'trophyShelf',
    href: null,
    labelKey: 'office.hotspots.trophy_shelf',
    hintKey: 'office.hotspots.trophy_shelf_hint'
  },
  { key: 'buddy', href: null, labelKey: 'office.hotspots.buddy', hintKey: 'office.hotspots.buddy_hint' },
  { key: 'drawer', href: null, labelKey: 'office.hotspots.drawer', hintKey: 'office.hotspots.drawer_hint' },
  { key: 'activity', href: null, labelKey: 'office.hotspots.activity', hintKey: 'office.hotspots.activity_hint' }
] as const;

export const OFFICE_EMOTE_GLYPHS: Record<OfficeLiveEmote, string> = {
  wave: '👋',
  clap: '👏',
  laugh: '😄',
  heart: '❤️',
  thumbs: '👍'
};

/** A stable number for a person, used to pick how their figure looks. */
export function lookSeedOf(profileId: string): number {
  return [...profileId].reduce((sum, character) => sum + character.charCodeAt(0), 0);
}

/** Why a mission was picked for today, naming the skill it trains when there is one. */
export function missionReason(
  mission: Pick<OfficeMission, 'kind' | 'skillName'>,
  translate: (key: string, values?: Record<string, string | number>) => string
): string {
  return translate(`office.today.reasons.${mission.kind.toLowerCase()}`, { skill: mission.skillName ?? '' });
}

/** Where a mission is done in the learning product. */
export function missionHref(mission: Pick<OfficeMission, 'targetType' | 'targetId' | 'courseId'>): string {
  if (mission.targetType === 'lesson' && mission.courseId && mission.targetId) {
    return `/courses/${mission.courseId}/lessons/${mission.targetId}`;
  }

  return mission.targetType === 'practice_scenario' && mission.targetId
    ? `/lms/practice/${mission.targetId}`
    : '/lms/practice';
}

/**
 * Where a desk object leads. The monitor goes straight to today's next lesson and the headset to today's next
 * practice call when the plan has one, so the desk works as a "continue" button; otherwise each opens its page.
 */
export function hotspotHref(
  hotspot: { key: string; href: string | null },
  missions: Pick<OfficeMission, 'targetType' | 'targetId' | 'courseId' | 'isDone'>[] | null
): string | null {
  const open = (missions ?? []).filter((mission) => !mission.isDone);
  const next =
    hotspot.key === 'monitor'
      ? open.find((mission) => mission.targetType === 'lesson')
      : hotspot.key === 'headset'
        ? open.find((mission) => mission.targetType !== 'lesson')
        : undefined;

  return next ? missionHref(next) : hotspot.href;
}

export type OfficeHotspot = (typeof OFFICE_HOTSPOTS)[number];
export type OfficeHotspotId = OfficeHotspot['key'];
export type OfficeClassicHotspot = Exclude<OfficeHotspot, { key: 'activity' }>;

export const OFFICE_CLASSIC_HOTSPOTS = OFFICE_HOTSPOTS.filter(
  (hotspot): hotspot is OfficeClassicHotspot => hotspot.key !== 'activity'
);

export const OFFICE_RARITY_STYLES: Record<string, { labelKey: string; chipClass: string; tileClass: string }> = {
  COMMON: {
    labelKey: 'office.rarity.common',
    chipClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
    tileClass: 'from-slate-50 to-slate-100 dark:from-slate-800 dark:to-slate-900'
  },
  UNCOMMON: {
    labelKey: 'office.rarity.uncommon',
    chipClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
    tileClass: 'from-emerald-50 to-teal-100 dark:from-emerald-950 dark:to-slate-900'
  },
  RARE: {
    labelKey: 'office.rarity.rare',
    chipClass: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200',
    tileClass: 'from-sky-50 to-blue-100 dark:from-blue-950 dark:to-slate-900'
  },
  EPIC: {
    labelKey: 'office.rarity.epic',
    chipClass: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200',
    tileClass: 'from-violet-50 to-fuchsia-100 dark:from-violet-950 dark:to-slate-900'
  },
  LEGENDARY: {
    labelKey: 'office.rarity.legendary',
    chipClass: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
    tileClass: 'from-amber-50 to-orange-100 dark:from-amber-950 dark:to-slate-900'
  },
  ACHIEVEMENT: {
    labelKey: 'office.rarity.achievement',
    chipClass: 'bg-pink-100 text-pink-800 dark:bg-pink-950 dark:text-pink-200',
    tileClass: 'from-pink-50 to-rose-100 dark:from-pink-950 dark:to-slate-900'
  },
  SKILL: {
    labelKey: 'office.rarity.skill',
    chipClass: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200',
    tileClass: 'from-cyan-50 to-sky-100 dark:from-cyan-950 dark:to-slate-900'
  }
};

export function hotspotHasIndicator(key: OfficeHotspotId, indicators: OfficeIndicators | null): boolean {
  if (!indicators) return false;
  if (key === 'headset') return indicators.openPracticeAssignments > 0;
  if (key === 'drawer') return indicators.newItems > 0 || indicators.unplacedItems > 0;

  return false;
}

export function toPlaceable(item: OfficeInventoryItem): OfficePlaceableItem {
  return { zone: item.zone as OfficeZoneKey, footprint: item.footprint, variants: item.variants };
}

export function placeableById(inventory: OfficeInventoryItem[]): Map<string, OfficePlaceableItem> {
  return new Map(inventory.map((item) => [item.id, toPlaceable(item)]));
}

export function templateOf(layout: OfficeLayout): OfficeTemplate {
  return findOfficeTemplate(layout.templateKey) ?? OFFICE_STARTER_TEMPLATE;
}

/** Whether `candidate` placements form a layout the server would accept for this inventory and slot limit. */
export function isLayoutValid(
  templateKey: string,
  placements: OfficePlacement[],
  inventory: OfficeInventoryItem[],
  slotLimit: number
): boolean {
  const layout: OfficeLayout = { schemaVersion: 1, templateKey, placements };

  return validateOfficeLayout(layout, placeableById(inventory), slotLimit).length === 0;
}

/** A placement for an unplaced item at the first free cell of its zone, or null when the zone has no room. */
export function firstFreePlacement(
  templateKey: string,
  placements: OfficePlacement[],
  inventory: OfficeInventoryItem[],
  item: OfficeInventoryItem
): OfficePlacement | null {
  const layout: OfficeLayout = { schemaVersion: 1, templateKey, placements };
  const cell = findFreeOfficeCell(layout, placeableById(inventory), toPlaceable(item));
  if (!cell) return null;

  return {
    inventoryId: item.id,
    zone: item.zone as OfficeZoneKey,
    x: cell.x,
    y: cell.y,
    rotation: 0,
    variant: item.variants[0] ?? null
  };
}

export function nextRotation(rotation: OfficeRotation): OfficeRotation {
  return ((rotation + 90) % 360) as OfficeRotation;
}

export function nextVariant(variants: string[], current: string | null): string | null {
  if (!variants.length) return null;

  const index = current ? variants.indexOf(current) : -1;

  return variants[(index + 1) % variants.length];
}

export function itemNameKey(key: string): string {
  return `office.items.${key.replaceAll('-', '_')}`;
}
