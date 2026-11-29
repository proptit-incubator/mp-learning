import type { OfficeFootprint, OfficeZoneKey } from '../functions/office-workspace';

export const OFFICE_ITEM_CATEGORIES = ['DESK_DECOR', 'ELECTRONICS', 'WALL_DECOR', 'FLOOR_DECOR'] as const;
export const OFFICE_ITEM_RARITIES = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'ACHIEVEMENT'] as const;
export const OFFICE_ITEM_COLLECTIONS = ['mp-signature', 'cozy-office', 'botanical'] as const;

export type OfficeItemCategory = (typeof OFFICE_ITEM_CATEGORIES)[number];
export type OfficeItemRarity = (typeof OFFICE_ITEM_RARITIES)[number];
export type OfficeItemCollection = (typeof OFFICE_ITEM_COLLECTIONS)[number];

export interface OfficeCatalogSeedItem {
  key: string;
  category: OfficeItemCategory;
  rarity: OfficeItemRarity;
  collection: OfficeItemCollection;
  /** Null for an item that is never sold and only granted. */
  priceCoin: number | null;
  levelRequired: number;
  /** The Office Level whose level-up grants this item, when it is a level reward. */
  grantedAtLevel: number | null;
  zone: OfficeZoneKey;
  footprint: OfficeFootprint;
  variants: readonly string[];
}

const SINGLE_CELL: OfficeFootprint = { width: 1, depth: 1 };

/**
 * The built-in catalogue. Every model is drawn procedurally in the dashboard under the same key, so each item is
 * original MPT work with no third-party asset licence attached.
 */
export const OFFICE_CATALOG_SEED: readonly OfficeCatalogSeedItem[] = [
  {
    key: 'pen-cup',
    category: 'DESK_DECOR',
    rarity: 'COMMON',
    collection: 'cozy-office',
    priceCoin: 50,
    levelRequired: 1,
    grantedAtLevel: null,
    zone: 'desk',
    footprint: SINGLE_CELL,
    variants: ['sand', 'teal', 'coral']
  },
  {
    key: 'succulent',
    category: 'DESK_DECOR',
    rarity: 'COMMON',
    collection: 'botanical',
    priceCoin: 60,
    levelRequired: 1,
    grantedAtLevel: null,
    zone: 'desk',
    footprint: SINGLE_CELL,
    variants: ['terracotta', 'white', 'teal']
  },
  {
    key: 'book-stack',
    category: 'DESK_DECOR',
    rarity: 'COMMON',
    collection: 'cozy-office',
    priceCoin: 80,
    levelRequired: 1,
    grantedAtLevel: null,
    zone: 'desk',
    footprint: SINGLE_CELL,
    variants: ['warm', 'cool']
  },
  {
    key: 'photo-frame',
    category: 'DESK_DECOR',
    rarity: 'COMMON',
    collection: 'cozy-office',
    priceCoin: 90,
    levelRequired: 1,
    grantedAtLevel: null,
    zone: 'desk',
    footprint: SINGLE_CELL,
    variants: ['oak', 'white', 'black']
  },
  {
    key: 'desk-lamp',
    category: 'DESK_DECOR',
    rarity: 'COMMON',
    collection: 'mp-signature',
    priceCoin: 120,
    levelRequired: 1,
    grantedAtLevel: null,
    zone: 'desk',
    footprint: SINGLE_CELL,
    variants: ['brand', 'white', 'black']
  },
  {
    key: 'mini-speaker',
    category: 'ELECTRONICS',
    rarity: 'UNCOMMON',
    collection: 'mp-signature',
    priceCoin: 220,
    levelRequired: 2,
    grantedAtLevel: null,
    zone: 'desk',
    footprint: SINGLE_CELL,
    variants: ['graphite', 'sand']
  },
  {
    key: 'desk-globe',
    category: 'DESK_DECOR',
    rarity: 'UNCOMMON',
    collection: 'cozy-office',
    priceCoin: 260,
    levelRequired: 3,
    grantedAtLevel: null,
    zone: 'desk',
    footprint: SINGLE_CELL,
    variants: ['ocean', 'vintage']
  },
  {
    key: 'robot-figure',
    category: 'DESK_DECOR',
    rarity: 'UNCOMMON',
    collection: 'mp-signature',
    priceCoin: 300,
    levelRequired: 4,
    grantedAtLevel: null,
    zone: 'desk',
    footprint: SINGLE_CELL,
    variants: ['brand', 'sunny']
  },
  {
    key: 'terrarium',
    category: 'DESK_DECOR',
    rarity: 'RARE',
    collection: 'botanical',
    priceCoin: 650,
    levelRequired: 6,
    grantedAtLevel: null,
    zone: 'desk',
    footprint: { width: 2, depth: 1 },
    variants: ['moss']
  },
  {
    key: 'wall-clock',
    category: 'WALL_DECOR',
    rarity: 'COMMON',
    collection: 'cozy-office',
    priceCoin: 140,
    levelRequired: 1,
    grantedAtLevel: null,
    zone: 'wall',
    footprint: SINGLE_CELL,
    variants: ['oak', 'white', 'black']
  },
  {
    key: 'poster',
    category: 'WALL_DECOR',
    rarity: 'COMMON',
    collection: 'mp-signature',
    priceCoin: 100,
    levelRequired: 1,
    grantedAtLevel: null,
    zone: 'wall',
    footprint: { width: 1, depth: 2 },
    variants: ['sunrise', 'mountain', 'brand']
  },
  {
    key: 'framed-art',
    category: 'WALL_DECOR',
    rarity: 'UNCOMMON',
    collection: 'cozy-office',
    priceCoin: 240,
    levelRequired: 2,
    grantedAtLevel: null,
    zone: 'wall',
    footprint: { width: 2, depth: 1 },
    variants: ['landscape', 'abstract']
  },
  {
    key: 'string-lights',
    category: 'WALL_DECOR',
    rarity: 'UNCOMMON',
    collection: 'cozy-office',
    priceCoin: 320,
    levelRequired: 3,
    grantedAtLevel: null,
    zone: 'wall',
    footprint: { width: 3, depth: 1 },
    variants: ['warm']
  },
  {
    key: 'hanging-planter',
    category: 'WALL_DECOR',
    rarity: 'RARE',
    collection: 'botanical',
    priceCoin: 700,
    levelRequired: 6,
    grantedAtLevel: null,
    zone: 'wall',
    footprint: { width: 1, depth: 2 },
    variants: ['ivy']
  },
  {
    key: 'rug',
    category: 'FLOOR_DECOR',
    rarity: 'COMMON',
    collection: 'cozy-office',
    priceCoin: 150,
    levelRequired: 1,
    grantedAtLevel: null,
    zone: 'floor',
    footprint: { width: 4, depth: 3 },
    variants: ['sand', 'teal', 'rose']
  },
  {
    key: 'floor-plant',
    category: 'FLOOR_DECOR',
    rarity: 'UNCOMMON',
    collection: 'botanical',
    priceCoin: 350,
    levelRequired: 2,
    grantedAtLevel: null,
    zone: 'floor',
    footprint: SINGLE_CELL,
    variants: ['terracotta', 'white']
  },
  {
    key: 'floor-lamp',
    category: 'FLOOR_DECOR',
    rarity: 'UNCOMMON',
    collection: 'mp-signature',
    priceCoin: 400,
    levelRequired: 3,
    grantedAtLevel: null,
    zone: 'floor',
    footprint: SINGLE_CELL,
    variants: ['brand', 'white']
  },
  {
    key: 'bean-bag',
    category: 'FLOOR_DECOR',
    rarity: 'RARE',
    collection: 'cozy-office',
    priceCoin: 800,
    levelRequired: 5,
    grantedAtLevel: null,
    zone: 'floor',
    footprint: { width: 2, depth: 2 },
    variants: ['mustard', 'teal']
  },
  {
    key: 'welcome-pennant',
    category: 'WALL_DECOR',
    rarity: 'ACHIEVEMENT',
    collection: 'mp-signature',
    priceCoin: null,
    levelRequired: 1,
    grantedAtLevel: 2,
    zone: 'wall',
    footprint: SINGLE_CELL,
    variants: ['brand']
  },
  {
    key: 'rank-nameplate',
    category: 'DESK_DECOR',
    rarity: 'ACHIEVEMENT',
    collection: 'mp-signature',
    priceCoin: null,
    levelRequired: 1,
    grantedAtLevel: 6,
    zone: 'desk',
    footprint: { width: 2, depth: 1 },
    variants: ['brand']
  }
];

export function findOfficeCatalogSeedItem(key: string): OfficeCatalogSeedItem | null {
  return OFFICE_CATALOG_SEED.find((item) => item.key === key) ?? null;
}
