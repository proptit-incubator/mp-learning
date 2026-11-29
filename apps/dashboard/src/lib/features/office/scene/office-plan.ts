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

export const OFFICE_BOUNDS: FloorRect = { minX: -2.4, maxX: 15.6, minZ: -2, maxZ: 10 };

export const OFFICE_SPOTS = {
  myDesk: { x: 0.9, z: 1.5, heading: 0.42 },
  colleagues: { x: 4.2, z: 4.5, heading: -1.25 },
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
  colleagues: { rects: [OFFICE_BOUNDS], sign: [6.2, 2.05, 4.4] }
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

/** Furniture footprints drawn on the floor plan, as centre x, centre z, width, depth. */
export const OFFICE_PLAN_FURNITURE: [number, number, number, number][] = [
  [-0.2, -1.5, 2, 0.8],
  [6.2, 2.3, 2.9, 1.5],
  [6.2, 6.4, 2.9, 1.5],
  [10.3, 6.4, 2.9, 1.5],
  [9.6, 2.3, 1.9, 0.75],
  [13.6, 0.1, 2.6, 1.05],
  [2.2, 9.35, 2.3, 0.9],
  [6.6, 9.66, 3.2, 0.6]
];

/** Partitions and glass walls drawn on the floor plan, as x1, z1, x2, z2. */
export const OFFICE_PLAN_WALLS: [number, number, number, number][] = [
  [2.52, -2, 2.52, 0.5],
  [11.6, -2, 11.6, 0.8],
  [11.6, 1.9, 11.6, 2.2],
  [11.6, 2.2, 15.6, 2.2]
];
