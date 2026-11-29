import type { OfficeCellRect, OfficeTemplate, OfficeZoneKey } from '@cio/utils/functions/office-workspace';

export const ROOM = { minX: -2.4, minZ: -2, width: 4.8, depth: 4, wallHeight: 2.8, wallThickness: 0.12 } as const;
export const DESK = { minX: -1.2, minZ: -1.9, width: 2, depth: 0.8, topY: 0.78 } as const;
export const WALL = { minX: -2.4, topY: 2.6, surfaceZ: -1.995 } as const;

export interface ZonePose {
  x: number;
  y: number;
  z: number;
}

/** Where the centre of a cell rectangle sits in the scene: on the desk top, on the floor, or flat on the back wall. */
export function zoneRectCentre(template: OfficeTemplate, zone: OfficeZoneKey, rect: OfficeCellRect): ZonePose {
  const cell = template.zones[zone].cellSize;
  const across = (rect.x + rect.width / 2) * cell;
  const along = (rect.y + rect.depth / 2) * cell;

  if (zone === 'desk') return { x: DESK.minX + across, y: DESK.topY, z: DESK.minZ + along };
  if (zone === 'floor') return { x: ROOM.minX + across, y: 0, z: ROOM.minZ + along };

  return { x: WALL.minX + across, y: WALL.topY - along, z: WALL.surfaceZ };
}

/** The cell under a point of a zone's surface, given in that zone's two in-plane scene coordinates. */
export function zonePointToCell(
  template: OfficeTemplate,
  zone: OfficeZoneKey,
  point: { x: number; y: number; z: number }
): { x: number; y: number } {
  const cell = template.zones[zone].cellSize;

  if (zone === 'desk') return { x: (point.x - DESK.minX) / cell, y: (point.z - DESK.minZ) / cell };
  if (zone === 'floor') return { x: (point.x - ROOM.minX) / cell, y: (point.z - ROOM.minZ) / cell };

  return { x: (point.x - WALL.minX) / cell, y: (WALL.topY - point.y) / cell };
}

export function reservedSlotCentre(template: OfficeTemplate, zone: OfficeZoneKey, slot: string): ZonePose {
  const reserved = template.zones[zone].reserved.find((candidate) => candidate.slot === slot);
  if (!reserved) throw new Error(`Template ${template.key} has no ${slot} slot in ${zone}`);

  return zoneRectCentre(template, zone, reserved);
}
