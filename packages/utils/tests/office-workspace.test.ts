import { describe, expect, it } from 'vitest';
import { OFFICE_CATALOG_SEED } from '../src/constants/office-catalog';
import {
  OFFICE_STARTER_TEMPLATE,
  emptyOfficeLayout,
  findFreeOfficeCell,
  rectsOverlap,
  rotatedFootprint,
  validateOfficeLayout,
  type OfficeLayout,
  type OfficePlaceableItem,
  type OfficePlacement
} from '../src/functions/office-workspace';

const deskItem: OfficePlaceableItem = { zone: 'desk', footprint: { width: 1, depth: 1 }, variants: ['sand', 'teal'] };
const wideDeskItem: OfficePlaceableItem = { zone: 'desk', footprint: { width: 2, depth: 1 }, variants: [] };
const wallItem: OfficePlaceableItem = { zone: 'wall', footprint: { width: 1, depth: 2 }, variants: [] };
const rug: OfficePlaceableItem = { zone: 'floor', footprint: { width: 4, depth: 3 }, variants: [] };

const owned = new Map<string, OfficePlaceableItem>([
  ['desk-a', deskItem],
  ['desk-b', deskItem],
  ['desk-wide', wideDeskItem],
  ['wall-a', wallItem],
  ['rug', rug]
]);

function place(inventoryId: string, overrides: Partial<OfficePlacement> = {}): OfficePlacement {
  return { inventoryId, zone: 'desk', x: 0, y: 0, rotation: 0, variant: null, ...overrides };
}

function layoutOf(...placements: OfficePlacement[]): OfficeLayout {
  return { ...emptyOfficeLayout(), placements };
}

function issueCodes(layout: OfficeLayout, slotLimit = 6) {
  return validateOfficeLayout(layout, owned, slotLimit).map((issue) => issue.code);
}

describe('office layout validation', () => {
  it('accepts an empty layout and a layout of free cells', () => {
    expect(issueCodes(emptyOfficeLayout())).toEqual([]);
    expect(
      issueCodes(
        layoutOf(
          place('desk-a', { x: 0, y: 0, variant: 'teal' }),
          place('desk-b', { x: 0, y: 3 }),
          place('wall-a', { zone: 'wall', x: 10, y: 0 }),
          place('rug', { zone: 'floor', x: 4, y: 6 })
        )
      )
    ).toEqual([]);
  });

  it('rejects an unknown template or schema version', () => {
    expect(issueCodes({ ...emptyOfficeLayout(), templateKey: 'penthouse' })).toEqual(['UNKNOWN_TEMPLATE']);
    expect(issueCodes({ ...emptyOfficeLayout(), schemaVersion: 99 })).toEqual(['SCHEMA_VERSION']);
  });

  it('rejects an item the person does not own', () => {
    expect(issueCodes(layoutOf(place('someone-elses-item')))).toEqual(['NOT_OWNED']);
  });

  it('rejects placing one inventory item twice', () => {
    expect(issueCodes(layoutOf(place('desk-a', { x: 0 }), place('desk-a', { x: 5, y: 1 })))).toEqual([
      'DUPLICATE_ITEM'
    ]);
  });

  it('rejects an item in a zone it does not belong to', () => {
    expect(issueCodes(layoutOf(place('desk-a', { zone: 'floor', x: 5, y: 8 })))).toEqual(['WRONG_ZONE']);
  });

  it('rejects cells outside the zone, negative or fractional', () => {
    expect(issueCodes(layoutOf(place('desk-a', { x: 10, y: 0 })))).toEqual(['OUT_OF_BOUNDS']);
    expect(issueCodes(layoutOf(place('desk-a', { x: -1, y: 0 })))).toEqual(['OUT_OF_BOUNDS']);
    expect(issueCodes(layoutOf(place('desk-a', { x: 0.5, y: 0 })))).toEqual(['OUT_OF_BOUNDS']);
    expect(issueCodes(layoutOf(place('desk-wide', { x: 9, y: 3 })))).toEqual(['OUT_OF_BOUNDS']);
  });

  it('rejects a cell reserved for a functional object', () => {
    const monitor = OFFICE_STARTER_TEMPLATE.zones.desk.reserved.find((slot) => slot.slot === 'monitor')!;

    expect(issueCodes(layoutOf(place('desk-a', { x: monitor.x, y: monitor.y })))).toEqual(['RESERVED_SLOT']);
    expect(issueCodes(layoutOf(place('desk-wide', { x: monitor.x - 1, y: monitor.y })))).toEqual(['RESERVED_SLOT']);
    expect(issueCodes(layoutOf(place('rug', { zone: 'floor', x: 3, y: 2 })))).toEqual(['RESERVED_SLOT']);
  });

  it('rejects two items sharing a cell but allows the same cell in different zones', () => {
    expect(issueCodes(layoutOf(place('desk-a', { x: 0, y: 1 }), place('desk-wide', { x: 0, y: 1 })))).toEqual([
      'COLLISION'
    ]);
    expect(
      issueCodes(layoutOf(place('desk-a', { x: 0, y: 0 }), place('wall-a', { zone: 'wall', x: 2, y: 0 })))
    ).toEqual([]);
  });

  it('uses the rotated footprint for bounds and collisions', () => {
    expect(rotatedFootprint({ width: 2, depth: 1 }, 90)).toEqual({ width: 1, depth: 2 });
    expect(rotatedFootprint({ width: 2, depth: 1 }, 180)).toEqual({ width: 2, depth: 1 });
    expect(issueCodes(layoutOf(place('desk-wide', { x: 9, y: 1, rotation: 90 })))).toEqual([]);
    expect(issueCodes(layoutOf(place('desk-wide', { x: 9, y: 3, rotation: 90 })))).toEqual(['OUT_OF_BOUNDS']);
    expect(
      issueCodes(layoutOf(place('desk-wide', { x: 0, y: 0, rotation: 90 }), place('desk-a', { x: 0, y: 1 })))
    ).toEqual(['COLLISION']);
  });

  it('rejects rotating a wall item and an unknown rotation', () => {
    expect(issueCodes(layoutOf(place('wall-a', { zone: 'wall', x: 10, y: 0, rotation: 90 })))).toEqual([
      'ROTATION_NOT_ALLOWED'
    ]);
    expect(issueCodes(layoutOf(place('desk-a', { rotation: 45 as never })))).toEqual(['ROTATION_NOT_ALLOWED']);
  });

  it('rejects a colour variant the item does not have', () => {
    expect(issueCodes(layoutOf(place('desk-a', { variant: 'neon' })))).toEqual(['UNKNOWN_VARIANT']);
  });

  it('rejects more placements than the rank allows', () => {
    const layout = layoutOf(place('desk-a', { x: 0, y: 0 }), place('desk-b', { x: 0, y: 1 }));

    expect(issueCodes(layout, 1)).toEqual(['SLOT_LIMIT']);
    expect(issueCodes(layout, 2)).toEqual([]);
  });

  it('reports which inventory item each issue belongs to', () => {
    const issues = validateOfficeLayout(layoutOf(place('desk-a'), place('ghost', { x: 5, y: 1 })), owned, 6);

    expect(issues).toEqual([{ code: 'NOT_OWNED', inventoryId: 'ghost' }]);
  });
});

describe('office grid helpers', () => {
  it('treats touching rectangles as not overlapping', () => {
    expect(rectsOverlap({ x: 0, y: 0, width: 2, depth: 1 }, { x: 2, y: 0, width: 1, depth: 1 })).toBe(false);
    expect(rectsOverlap({ x: 0, y: 0, width: 2, depth: 1 }, { x: 1, y: 0, width: 1, depth: 1 })).toBe(true);
  });

  it('finds the first free cell past reserved slots and placed items', () => {
    expect(findFreeOfficeCell(emptyOfficeLayout(), owned, deskItem)).toEqual({ x: 0, y: 0 });
    expect(findFreeOfficeCell(layoutOf(place('desk-a', { x: 0, y: 0 })), owned, deskItem)).toEqual({ x: 2, y: 0 });
    expect(findFreeOfficeCell(emptyOfficeLayout(), owned, rug)).toEqual({ x: 8, y: 2 });
  });

  it('returns null when the zone has no room left', () => {
    const giant: OfficePlaceableItem = { zone: 'desk', footprint: { width: 10, depth: 4 }, variants: [] };

    expect(findFreeOfficeCell(emptyOfficeLayout(), owned, giant)).toBeNull();
  });
});

describe('starter template', () => {
  it('keeps reserved slots inside their zone and apart from each other', () => {
    for (const zone of Object.values(OFFICE_STARTER_TEMPLATE.zones)) {
      zone.reserved.forEach((slot, index) => {
        expect(slot.x + slot.width).toBeLessThanOrEqual(zone.columns);
        expect(slot.y + slot.depth).toBeLessThanOrEqual(zone.rows);
        zone.reserved.slice(index + 1).forEach((other) => expect(rectsOverlap(slot, other)).toBe(false));
      });
    }
  });

  it('has room for every catalogue item in its own zone', () => {
    for (const item of OFFICE_CATALOG_SEED) {
      const placeable = { zone: item.zone, footprint: item.footprint, variants: item.variants };

      expect(findFreeOfficeCell(emptyOfficeLayout(), new Map(), placeable), item.key).not.toBeNull();
    }
  });
});
