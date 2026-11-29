export interface FloorRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface OfficeSpot {
  x: number;
  z: number;
  /** Heading in radians; 0 looks toward -Z, positive turns left. */
  heading: number;
}

export const OFFICE_BOUNDS: FloorRect = { minX: -2.4, maxX: 34.8, minZ: -2, maxZ: 10 };

export const OFFICE_SPOTS = {
  myDesk: { x: 0.9, z: 1.5, heading: 0.42 },
  colleagues: { x: 16.2, z: 4, heading: -Math.PI / 2 },
  lounge: { x: 2.4, z: 6, heading: Math.PI },
  meetingRoom: { x: 10.6, z: 1.5, heading: -1.2 },
  brandWall: { x: 7.4, z: 0.6, heading: 0 }
} as const satisfies Record<string, OfficeSpot>;

export type OfficeSpotKey = keyof typeof OFFICE_SPOTS;

export const OFFICE_SPOT_KEYS = Object.keys(OFFICE_SPOTS) as OfficeSpotKey[];

interface OfficeArea {
  /** Floor rectangles that belong to the area; the first area containing a point wins. */
  rects: FloorRect[];
  /** Where the area's wayfinding sign floats, as scene x, y, z. */
  sign: [number, number, number];
}

export const OFFICE_AREAS: Record<OfficeSpotKey, OfficeArea> = {
  meetingRoom: { rects: [{ minX: 11.6, maxX: 15.6, minZ: -2, maxZ: 2.2 }], sign: [13.6, 2.25, 0.1] },
  myDesk: { rects: [{ minX: -2.4, maxX: 2.5, minZ: -2, maxZ: 2.6 }], sign: [-0.2, 2.3, -1.4] },
  lounge: {
    rects: [
      { minX: -2.4, maxX: 4.6, minZ: 5.5, maxZ: 10 },
      { minX: 4.6, maxX: 8.6, minZ: 8.3, maxZ: 10 }
    ],
    sign: [2.2, 2.05, 8.6]
  },
  brandWall: { rects: [{ minX: 2.5, maxX: 11.6, minZ: -2, maxZ: 0.75 }], sign: [7.6, 2.55, -1.9] },
  colleagues: { rects: [OFFICE_BOUNDS], sign: [25.2, 2.6, 4] }
};

/** Areas from most to least specific; the open floor comes last because it covers everything else. */
export const OFFICE_AREA_ORDER = Object.keys(OFFICE_AREAS) as OfficeSpotKey[];

/** The area a floor point belongs to. */
export function officeAreaAt(x: number, z: number): OfficeSpotKey {
  const match = OFFICE_AREA_ORDER.find((key) =>
    OFFICE_AREAS[key].rects.some((rect) => x >= rect.minX && x <= rect.maxX && z >= rect.minZ && z <= rect.maxZ)
  );

  return match ?? 'colleagues';
}

export interface OfficeBay {
  /** Where the bay's own origin sits on the floor. */
  x: number;
  z: number;
  /** Rotation about the vertical axis; 0 puts the desk against the wall at -Z, like the person's own bay. */
  facing: number;
}

/**
 * The colleagues' bays in seat order, the same order for everyone in the organization: pairs facing each other
 * across the aisle, walking away from the meeting room.
 */
export const OFFICE_BAYS: OfficeBay[] = [18, 22.8, 27.6, 32.4].flatMap((x) => [
  { x, z: 0, facing: 0 },
  { x, z: 8, facing: Math.PI }
]);

/** A point given in a bay's own coordinates, as a point on the office floor. */
export function bayPoint(bay: OfficeBay, x: number, z: number): { x: number; z: number } {
  const cos = Math.cos(bay.facing);
  const sin = Math.sin(bay.facing);

  return { x: bay.x + x * cos + z * sin, z: bay.z - x * sin + z * cos };
}

/** A floor rectangle given in a bay's own coordinates, as a rectangle on the office floor. */
export function bayRect(bay: OfficeBay, rect: FloorRect): FloorRect {
  const first = bayPoint(bay, rect.minX, rect.minZ);
  const second = bayPoint(bay, rect.maxX, rect.maxZ);

  return {
    minX: Math.min(first.x, second.x),
    maxX: Math.max(first.x, second.x),
    minZ: Math.min(first.z, second.z),
    maxZ: Math.max(first.z, second.z)
  };
}

/** Where a visitor stands to look at a bay's desk. */
export function bayVisitSpot(bay: OfficeBay): OfficeSpot {
  return { ...bayPoint(bay, 0.9, 1.5), heading: 0.42 + bay.facing };
}

/** Furniture footprints drawn on the floor plan, as centre x, centre z, width, depth. */
export const OFFICE_PLAN_FURNITURE: [number, number, number, number][] = [
  [-0.2, -1.5, 2, 0.8],
  [9.6, 2.3, 1.9, 0.75],
  [13.6, 0.1, 2.6, 1.05],
  [2.2, 9.35, 2.3, 0.9],
  [6.6, 9.66, 3.2, 0.6],
  ...OFFICE_BAYS.map((bay): [number, number, number, number] => {
    const desk = bayPoint(bay, -0.2, -1.5);

    return [desk.x, desk.z, 2, 0.8];
  })
];

/** Partitions and glass walls drawn on the floor plan, as x1, z1, x2, z2. */
export const OFFICE_PLAN_WALLS: [number, number, number, number][] = [
  [2.52, -2, 2.52, 0.5],
  [11.6, -2, 11.6, 0.8],
  [11.6, 1.9, 11.6, 2.2],
  [11.6, 2.2, 15.6, 2.2],
  [15.6, -2, 15.6, 2.2],
  ...OFFICE_BAYS.map((bay): [number, number, number, number] => {
    const from = bayPoint(bay, 2.4, -2);
    const to = bayPoint(bay, 2.4, 0.5);

    return [from.x, from.z, to.x, to.z];
  })
];
