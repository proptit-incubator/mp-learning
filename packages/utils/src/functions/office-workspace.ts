export const OFFICE_LAYOUT_SCHEMA_VERSION = 1;
export const OFFICE_ZONE_KEYS = ['desk', 'wall', 'floor'] as const;
export const OFFICE_ROTATIONS = [0, 90, 180, 270] as const;
export const OFFICE_FUNCTIONAL_SLOTS = [
  'monitor',
  'workArea',
  'headset',
  'pinboard',
  'bookshelf',
  'trophyShelf',
  'plant',
  'calendar',
  'coffee',
  'drawer',
  'wardrobe',
  'buddy',
  'desk',
  'chair'
] as const;

export type OfficeZoneKey = (typeof OFFICE_ZONE_KEYS)[number];
export type OfficeRotation = (typeof OFFICE_ROTATIONS)[number];
export type OfficeFunctionalSlot = (typeof OFFICE_FUNCTIONAL_SLOTS)[number];

export interface OfficeFootprint {
  width: number;
  depth: number;
}

export interface OfficeCellRect extends OfficeFootprint {
  x: number;
  y: number;
}

export interface OfficeReservedSlot extends OfficeCellRect {
  slot: OfficeFunctionalSlot;
}

export interface OfficeZone {
  columns: number;
  rows: number;
  /** Edge length of one grid cell in scene metres. */
  cellSize: number;
  allowsRotation: boolean;
  reserved: readonly OfficeReservedSlot[];
}

export interface OfficeTemplate {
  key: string;
  minLevel: number;
  zones: Record<OfficeZoneKey, OfficeZone>;
}

export interface OfficePlacement {
  inventoryId: string;
  zone: OfficeZoneKey;
  x: number;
  y: number;
  rotation: OfficeRotation;
  variant: string | null;
}

export interface OfficeLayout {
  schemaVersion: number;
  templateKey: string;
  placements: OfficePlacement[];
}

export interface OfficePlaceableItem {
  zone: OfficeZoneKey;
  footprint: OfficeFootprint;
  variants: readonly string[];
}

export type OfficeLayoutIssueCode =
  | 'UNKNOWN_TEMPLATE'
  | 'SCHEMA_VERSION'
  | 'NOT_OWNED'
  | 'DUPLICATE_ITEM'
  | 'WRONG_ZONE'
  | 'ROTATION_NOT_ALLOWED'
  | 'UNKNOWN_VARIANT'
  | 'OUT_OF_BOUNDS'
  | 'RESERVED_SLOT'
  | 'COLLISION'
  | 'SLOT_LIMIT';

export interface OfficeLayoutIssue {
  code: OfficeLayoutIssueCode;
  inventoryId: string | null;
}

export const OFFICE_STARTER_TEMPLATE: OfficeTemplate = {
  key: 'starter-desk',
  minLevel: 1,
  zones: {
    desk: {
      columns: 10,
      rows: 4,
      cellSize: 0.2,
      allowsRotation: true,
      reserved: [
        { slot: 'monitor', x: 3, y: 0, width: 4, depth: 1 },
        { slot: 'workArea', x: 3, y: 2, width: 4, depth: 2 },
        { slot: 'headset', x: 8, y: 2, width: 1, depth: 1 },
        { slot: 'coffee', x: 1, y: 2, width: 1, depth: 1 },
        { slot: 'calendar', x: 1, y: 0, width: 1, depth: 1 },
        { slot: 'plant', x: 9, y: 0, width: 1, depth: 1 }
      ]
    },
    wall: {
      columns: 12,
      rows: 4,
      cellSize: 0.4,
      allowsRotation: false,
      reserved: [
        { slot: 'bookshelf', x: 0, y: 1, width: 2, depth: 3 },
        { slot: 'pinboard', x: 3, y: 1, width: 3, depth: 2 },
        { slot: 'trophyShelf', x: 7, y: 0, width: 3, depth: 2 }
      ]
    },
    floor: {
      columns: 12,
      rows: 10,
      cellSize: 0.4,
      allowsRotation: true,
      reserved: [
        { slot: 'bookshelf', x: 0, y: 0, width: 2, depth: 1 },
        { slot: 'desk', x: 3, y: 0, width: 5, depth: 3 },
        { slot: 'chair', x: 4, y: 3, width: 3, depth: 2 },
        { slot: 'drawer', x: 8, y: 0, width: 1, depth: 2 },
        { slot: 'buddy', x: 10, y: 1, width: 1, depth: 1 },
        { slot: 'wardrobe', x: 0, y: 4, width: 1, depth: 1 }
      ]
    }
  }
};

export const OFFICE_TEMPLATES: readonly OfficeTemplate[] = [OFFICE_STARTER_TEMPLATE];

export function findOfficeTemplate(templateKey: string): OfficeTemplate | null {
  return OFFICE_TEMPLATES.find((template) => template.key === templateKey) ?? null;
}

export function emptyOfficeLayout(templateKey: string = OFFICE_STARTER_TEMPLATE.key): OfficeLayout {
  return { schemaVersion: OFFICE_LAYOUT_SCHEMA_VERSION, templateKey, placements: [] };
}

/** The cells a footprint covers once rotated; quarter turns swap width and depth. */
export function rotatedFootprint(footprint: OfficeFootprint, rotation: OfficeRotation): OfficeFootprint {
  const isQuarterTurn = rotation === 90 || rotation === 270;

  return isQuarterTurn ? { width: footprint.depth, depth: footprint.width } : footprint;
}

export function placementRect(placement: OfficePlacement, item: OfficePlaceableItem): OfficeCellRect {
  const footprint = rotatedFootprint(item.footprint, placement.rotation);

  return { x: placement.x, y: placement.y, width: footprint.width, depth: footprint.depth };
}

export function rectsOverlap(first: OfficeCellRect, second: OfficeCellRect): boolean {
  return (
    first.x < second.x + second.width &&
    second.x < first.x + first.width &&
    first.y < second.y + second.depth &&
    second.y < first.y + first.depth
  );
}

function isInsideZone(rect: OfficeCellRect, zone: OfficeZone): boolean {
  const isWholeCell = Number.isInteger(rect.x) && Number.isInteger(rect.y);

  return (
    isWholeCell && rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= zone.columns && rect.y + rect.depth <= zone.rows
  );
}

function placementIssue(
  placement: OfficePlacement,
  item: OfficePlaceableItem,
  template: OfficeTemplate
): OfficeLayoutIssueCode | null {
  const zone = template.zones[placement.zone];
  if (!zone || item.zone !== placement.zone) return 'WRONG_ZONE';
  if (!OFFICE_ROTATIONS.includes(placement.rotation)) return 'ROTATION_NOT_ALLOWED';
  if (!zone.allowsRotation && placement.rotation !== 0) return 'ROTATION_NOT_ALLOWED';
  if (placement.variant !== null && !item.variants.includes(placement.variant)) return 'UNKNOWN_VARIANT';

  const rect = placementRect(placement, item);
  if (!isInsideZone(rect, zone)) return 'OUT_OF_BOUNDS';
  if (zone.reserved.some((reserved) => rectsOverlap(rect, reserved))) return 'RESERVED_SLOT';

  return null;
}

/**
 * Checks a whole layout against its template, the items the person owns and their decoration slot limit.
 * `ownedItems` maps inventory id to the item it holds. Returns every issue found; an empty list means the layout
 * can be saved.
 */
export function validateOfficeLayout(
  layout: OfficeLayout,
  ownedItems: ReadonlyMap<string, OfficePlaceableItem>,
  slotLimit: number
): OfficeLayoutIssue[] {
  const template = findOfficeTemplate(layout.templateKey);
  if (!template) return [{ code: 'UNKNOWN_TEMPLATE', inventoryId: null }];
  if (layout.schemaVersion !== OFFICE_LAYOUT_SCHEMA_VERSION) return [{ code: 'SCHEMA_VERSION', inventoryId: null }];

  const issues: OfficeLayoutIssue[] = [];
  const seen = new Set<string>();
  const accepted: { zone: OfficeZoneKey; rect: OfficeCellRect }[] = [];

  if (layout.placements.length > slotLimit) issues.push({ code: 'SLOT_LIMIT', inventoryId: null });

  for (const placement of layout.placements) {
    const item = ownedItems.get(placement.inventoryId);
    if (!item) {
      issues.push({ code: 'NOT_OWNED', inventoryId: placement.inventoryId });
      continue;
    }

    if (seen.has(placement.inventoryId)) {
      issues.push({ code: 'DUPLICATE_ITEM', inventoryId: placement.inventoryId });
      continue;
    }

    seen.add(placement.inventoryId);

    const issue = placementIssue(placement, item, template);
    if (issue) {
      issues.push({ code: issue, inventoryId: placement.inventoryId });
      continue;
    }

    const rect = placementRect(placement, item);
    const collides = accepted.some((other) => other.zone === placement.zone && rectsOverlap(other.rect, rect));
    if (collides) {
      issues.push({ code: 'COLLISION', inventoryId: placement.inventoryId });
      continue;
    }

    accepted.push({ zone: placement.zone, rect });
  }

  return issues;
}

/** The first free cell of the item's zone where it fits unrotated, scanning row by row; null when the zone is full. */
export function findFreeOfficeCell(
  layout: OfficeLayout,
  ownedItems: ReadonlyMap<string, OfficePlaceableItem>,
  item: OfficePlaceableItem
): { x: number; y: number } | null {
  const template = findOfficeTemplate(layout.templateKey);
  if (!template) return null;

  const zone = template.zones[item.zone];
  const occupied = layout.placements
    .filter((placement) => placement.zone === item.zone && ownedItems.has(placement.inventoryId))
    .map((placement) => placementRect(placement, ownedItems.get(placement.inventoryId)!));

  for (let y = 0; y + item.footprint.depth <= zone.rows; y += 1) {
    for (let x = 0; x + item.footprint.width <= zone.columns; x += 1) {
      const rect = { x, y, width: item.footprint.width, depth: item.footprint.depth };
      const isBlocked =
        zone.reserved.some((reserved) => rectsOverlap(rect, reserved)) ||
        occupied.some((other) => rectsOverlap(rect, other));
      if (!isBlocked) return { x, y };
    }
  }

  return null;
}
