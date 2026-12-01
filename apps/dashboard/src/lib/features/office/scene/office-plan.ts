import type { OfficeGameTable } from '@cio/utils/functions/office-live';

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

const BAY_WIDTH = 4.8;
const COLUMNS_PER_BLOCK = 4;
const BLOCK_COUNT = 2;
const HUB_WIDTH = 4.8;
const WING_START_X = 15.6;
const SPINE_Z = 4;
const BAY_OFFSET_FROM_SPINE = 2;
const BAY_FRONT_REACH = 2.6;
const BLOCK_LENGTH = COLUMNS_PER_BLOCK * BAY_WIDTH;
const BLOCK_STARTS = Array.from(
  { length: BLOCK_COUNT },
  (_, block) => WING_START_X + block * (BLOCK_LENGTH + HUB_WIDTH)
);

/** The centre line of each pair of back-to-back bays along the work floor, nearest the lobby first. */
export const OFFICE_BAY_COLUMNS = BLOCK_STARTS.flatMap((start) =>
  Array.from({ length: COLUMNS_PER_BLOCK }, (_, column) => start + BAY_WIDTH * (column + 0.5))
);

export const OFFICE_BOUNDS: FloorRect = {
  minX: -2.4,
  maxX: BLOCK_STARTS[BLOCK_COUNT - 1] + BLOCK_LENGTH,
  minZ: -4,
  maxZ: 12
};

/**
 * The work floor: blocks of bays standing back to back against a central spine wall, so every bay opens onto a
 * window aisle, with a break-out hub in each gap between two blocks.
 */
export const OFFICE_WING = {
  startX: WING_START_X,
  endX: OFFICE_BOUNDS.maxX,
  bayWidth: BAY_WIDTH,
  spineZ: SPINE_Z,
  /** Where each stretch of the spine wall starts and ends along X. */
  spines: BLOCK_STARTS.map((start): [number, number] => [start, start + BLOCK_LENGTH]),
  /** The centre of each break-out hub along X. */
  hubs: BLOCK_STARTS.slice(1).map((start) => start - HUB_WIDTH / 2),
  northAisleZ: (OFFICE_BOUNDS.minZ + SPINE_Z - BAY_OFFSET_FROM_SPINE - BAY_FRONT_REACH) / 2,
  southAisleZ: (OFFICE_BOUNDS.maxZ + SPINE_Z + BAY_OFFSET_FROM_SPINE + BAY_FRONT_REACH) / 2
};

export const OFFICE_SPOTS = {
  myDesk: { x: 0.6, z: -0.4, heading: 0.3 },
  colleagues: { x: WING_START_X + 1, z: OFFICE_WING.northAisleZ, heading: -Math.PI / 2 },
  lounge: { x: 2.4, z: 8, heading: Math.PI },
  meetingRoom: { x: 10.6, z: -0.5, heading: -1.2 },
  brandWall: { x: 7.4, z: -0.9, heading: 0 },
  gameCorner: { x: 6.75, z: 7.1, heading: 0 },
  honorCorner: { x: 1.05, z: 3.1, heading: Math.PI }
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
  meetingRoom: { rects: [{ minX: 11.6, maxX: 15.6, minZ: -4, maxZ: 0.2 }], sign: [13.6, 2.25, -1.9] },
  myDesk: { rects: [], sign: [0, 2.3, 0] },
  lounge: {
    rects: [
      { minX: -2.4, maxX: 4.6, minZ: 7.5, maxZ: 12 },
      { minX: 4.6, maxX: 8.6, minZ: 10.3, maxZ: 12 }
    ],
    sign: [2.2, 2.05, 10.6]
  },
  brandWall: {
    rects: [
      { minX: 2.5, maxX: 11.6, minZ: -4, maxZ: -0.2 },
      { minX: -2.4, maxX: 2.5, minZ: -4, maxZ: 0.6 }
    ],
    sign: [7.6, 2.6, -3.9]
  },
  gameCorner: { rects: [{ minX: 4.4, maxX: 9.3, minZ: 3.2, maxZ: 7.6 }], sign: [6.75, 2.3, 4.9] },
  honorCorner: { rects: [{ minX: -2.4, maxX: 4.4, minZ: 3.2, maxZ: 7.5 }], sign: [1.05, 2.95, 7.1] },
  colleagues: {
    rects: [OFFICE_BOUNDS],
    sign: [WING_START_X + BLOCK_LENGTH / 2, 2.6, OFFICE_WING.northAisleZ]
  }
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
  /** Rotation about the vertical axis; 0 puts the desk against a wall at -Z of the bay. */
  facing: number;
}

/**
 * The bays in seat order, the same order for everyone in the organization: the two bays of a column stand back to
 * back against the spine, one opening onto the south aisle and one onto the north aisle.
 */
export const OFFICE_BAYS: OfficeBay[] = OFFICE_BAY_COLUMNS.flatMap((x) => [
  { x, z: SPINE_Z + BAY_OFFSET_FROM_SPINE, facing: 0 },
  { x, z: SPINE_Z - BAY_OFFSET_FROM_SPINE, facing: Math.PI }
]);

export const OFFICE_BAYS_PER_FLOOR = OFFICE_BAYS.length;

const HONOR_WALL_Z = 7.3;
const HONOR_WALL_THICKNESS = 0.12;
const PODIUM_DEPTH = 0.8;

/**
 * The honour corner by the west windows: a free-standing feature wall facing the lobby with the leaderboard on one
 * side, the department ranking on the other, and a three-step podium in between. Boards are given by the centre of
 * their face; `face` is the Z of the wall side they hang on.
 */
export const OFFICE_HONOR_CORNER = {
  wall: { minX: -2.35, maxX: 4.55, z: HONOR_WALL_Z, thickness: HONOR_WALL_THICKNESS, height: 2.94 },
  face: HONOR_WALL_Z - HONOR_WALL_THICKNESS / 2,
  leaderboard: { x: 3.4, y: 1.6 },
  departments: { x: -1.3, y: 1.6 },
  sign: { x: 1.05, y: 2.76 },
  podium: { minX: -0.15, maxX: 2.25, z: HONOR_WALL_Z - HONOR_WALL_THICKNESS / 2 - 0.04 - PODIUM_DEPTH / 2 },
  podiumDepth: PODIUM_DEPTH,
  tierWidth: 0.8,
  /** The steps from first place to third; first stands in the middle, second on its left as seen from the lobby. */
  tiers: [
    { rank: 1, x: 1.05, height: 0.6 },
    { rank: 2, x: 1.85, height: 0.42 },
    { rank: 3, x: 0.25, height: 0.3 }
  ]
} as const;

/** The floor the honour corner's wall and podium take up. */
export const OFFICE_HONOR_OBSTACLES: FloorRect[] = [
  {
    minX: OFFICE_HONOR_CORNER.wall.minX,
    maxX: OFFICE_HONOR_CORNER.wall.maxX,
    minZ: HONOR_WALL_Z - HONOR_WALL_THICKNESS / 2,
    maxZ: HONOR_WALL_Z + HONOR_WALL_THICKNESS / 2
  },
  {
    minX: OFFICE_HONOR_CORNER.podium.minX,
    maxX: OFFICE_HONOR_CORNER.podium.maxX,
    minZ: OFFICE_HONOR_CORNER.podium.z - PODIUM_DEPTH / 2,
    maxZ: OFFICE_HONOR_CORNER.face
  }
];

/** How close the person stands to a board of the honour corner before the use key opens it. */
export const OFFICE_LEADERBOARD_REACH = 4.6;

/** Where each game table stands in the game corner. */
export const OFFICE_GAME_SPOTS: Record<OfficeGameTable, { x: number; z: number }> = {
  'caro-1': { x: 5.6, z: 4.9 },
  'caro-2': { x: 7.9, z: 4.9 }
};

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

/** The floor a bay takes up, in the bay's own coordinates. */
export const OFFICE_BAY_RECT: FloorRect = { minX: -2.4, maxX: 2.4, minZ: -2, maxZ: BAY_FRONT_REACH };

/** Whether a floor point lies in the given bay. */
export function isInBay(bay: OfficeBay, x: number, z: number): boolean {
  const rect = bayRect(bay, OFFICE_BAY_RECT);

  return x >= rect.minX && x <= rect.maxX && z >= rect.minZ && z <= rect.maxZ;
}

/** Where a visitor stands to look at a bay's desk. */
export function bayVisitSpot(bay: OfficeBay): OfficeSpot {
  return { ...bayPoint(bay, 0.9, 1.5), heading: 0.42 + bay.facing };
}

/** Furniture footprints drawn on the floor plan, as centre x, centre z, width, depth. */
export const OFFICE_PLAN_FURNITURE: [number, number, number, number][] = [
  [0, -3.45, 2.3, 0.9],
  [7.6, -2.5, 3.2, 0.7],
  [9.6, 2.3, 1.9, 0.75],
  [13.6, -1.9, 2.6, 1.05],
  [2.2, 11.35, 2.3, 0.9],
  [6.6, 11.66, 3.2, 0.6],
  [
    (OFFICE_HONOR_CORNER.podium.minX + OFFICE_HONOR_CORNER.podium.maxX) / 2,
    OFFICE_HONOR_CORNER.podium.z,
    OFFICE_HONOR_CORNER.podium.maxX - OFFICE_HONOR_CORNER.podium.minX,
    PODIUM_DEPTH
  ],
  ...Object.values(OFFICE_GAME_SPOTS).map(({ x, z }): [number, number, number, number] => [x, z, 0.9, 0.9]),
  ...OFFICE_WING.hubs.map((x): [number, number, number, number] => [x, SPINE_Z, 0.75, 1.9]),
  ...OFFICE_BAYS.map((bay): [number, number, number, number] => {
    const desk = bayPoint(bay, -0.2, -1.5);

    return [desk.x, desk.z, 2, 0.8];
  })
];

/** Walls, partitions and glass drawn on the floor plan, as x1, z1, x2, z2. */
export const OFFICE_PLAN_WALLS: [number, number, number, number][] = [
  [11.6, -4, 11.6, -1.2],
  [11.6, -0.1, 11.6, 0.2],
  [11.6, 0.2, 15.6, 0.2],
  [15.6, -4, 15.6, 0.2],
  [OFFICE_HONOR_CORNER.wall.minX, HONOR_WALL_Z, OFFICE_HONOR_CORNER.wall.maxX, HONOR_WALL_Z],
  ...OFFICE_WING.spines.map(([from, to]): [number, number, number, number] => [from, SPINE_Z, to, SPINE_Z]),
  ...OFFICE_BAYS.map((bay): [number, number, number, number] => {
    const from = bayPoint(bay, 2.4, -2);
    const to = bayPoint(bay, 2.4, 0.5);

    return [from.x, from.z, to.x, to.z];
  })
];
