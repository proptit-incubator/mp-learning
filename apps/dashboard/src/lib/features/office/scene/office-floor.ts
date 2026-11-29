import { Mesh, PlaneGeometry, RepeatWrapping, type Group } from 'three';

import { chair, monitor } from './furniture';
import {
  PALETTE,
  at,
  ball,
  block,
  contactShadow,
  cylinder,
  decal,
  flat,
  glowing,
  group,
  painted,
  paintedSurface,
  surface
} from './kit';
import { OFFICE_BOUNDS, type FloorRect } from './office-plan';
import { colleagueLook, seatedPerson, standingPerson } from './people';

export const OFFICE_CEILING_HEIGHT = 3;

const WIDTH = OFFICE_BOUNDS.maxX - OFFICE_BOUNDS.minX;
const DEPTH = OFFICE_BOUNDS.maxZ - OFFICE_BOUNDS.minZ;
const CENTRE_X = (OFFICE_BOUNDS.minX + OFFICE_BOUNDS.maxX) / 2;
const CENTRE_Z = (OFFICE_BOUNDS.minZ + OFFICE_BOUNDS.maxZ) / 2;
const WALL_THICKNESS = 0.12;

function rectAround(x: number, z: number, halfX: number, halfZ: number): FloorRect {
  return { minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ };
}

function shadowless<TObject extends Group | Mesh>(object: TObject): TObject {
  object.traverse((part) => {
    part.castShadow = false;
  });

  return object;
}

function floorTexture() {
  const texture = painted('office-floor', [512, 512], (context, width, height) => {
    context.fillStyle = '#cdb394';
    context.fillRect(0, 0, width, height);
    const plankHeight = height / 8;
    for (let row = 0; row < 8; row += 1) {
      const offset = row % 2 === 0 ? 0 : width / 3;
      for (let column = -1; column < 3; column += 1) {
        const shade = (row * 3 + (column + 1) * 5) % 4;
        context.fillStyle = ['#dcc6a8', '#d8c0a0', '#d3ba99', '#e0cbae'][shade];
        context.fillRect(offset + column * (width / 2), row * plankHeight, width / 2 - 2, plankHeight - 2);
      }
    }
  });
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(WIDTH / 1.6, DEPTH / 1.6);

  return texture;
}

function floor(): Group {
  const planks = new Mesh(new PlaneGeometry(WIDTH, DEPTH), paintedSurface(floorTexture(), 0.62));
  planks.rotation.x = -Math.PI / 2;
  planks.position.set(CENTRE_X, 0.002, CENTRE_Z);
  planks.receiveShadow = true;
  const slab = shadowless(block([WIDTH + 0.3, 0.2, DEPTH + 0.3], surface('#b9a488'), [CENTRE_X, -0.1, CENTRE_Z], 0.02));

  return group(slab, planks);
}

function carpet(x: number, z: number, width: number, depth: number, color: string): Mesh {
  const tile = block([width, 0.014, depth], surface(color, { roughness: 1 }), [x, 0.007, z], 0.006);
  tile.castShadow = false;

  return tile;
}

function skylineTexture() {
  return painted('office-skyline', [1024, 512], (context, width, height) => {
    const sky = context.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#8ec5ee');
    sky.addColorStop(0.55, '#d6ecfa');
    sky.addColorStop(1, '#f6ead6');
    context.fillStyle = sky;
    context.fillRect(0, 0, width, height);
    context.fillStyle = 'rgba(255, 255, 255, 0.85)';
    [
      [160, 110, 46],
      [220, 124, 34],
      [640, 90, 40],
      [700, 104, 30],
      [880, 150, 36]
    ].forEach(([x, y, radius]) => {
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fill();
    });
    for (let layer = 0; layer < 2; layer += 1) {
      let cursor = 0;
      let index = layer * 7;
      while (cursor < width) {
        const towerWidth = 44 + ((index * 37) % 60);
        const towerHeight = (layer ? 150 : 210) + ((index * 53) % 130);
        context.fillStyle = layer ? '#7d95b6' : '#a9bcd4';
        context.fillRect(cursor, height - towerHeight, towerWidth, towerHeight);
        context.fillStyle = 'rgba(255, 255, 255, 0.28)';
        for (let windowY = height - towerHeight + 12; windowY < height - 10; windowY += 18) {
          context.fillRect(cursor + 8, windowY, towerWidth - 16, 6);
        }

        cursor += towerWidth + 10 + ((index * 11) % 26);
        index += 1;
      }
    }
  });
}

function glassFacade(): Group {
  const frame = surface(PALETTE.graphite, { roughness: 0.5, metalness: 0.3 });
  const x = OFFICE_BOUNDS.minX - 0.03;
  const posts: Mesh[] = [];
  for (let z = OFFICE_BOUNDS.minZ; z <= OFFICE_BOUNDS.maxZ + 0.01; z += 1.5) {
    posts.push(block([0.07, OFFICE_CEILING_HEIGHT, 0.07], frame, [x, OFFICE_CEILING_HEIGHT / 2, z], 0.01));
  }

  const glass = decal([DEPTH, OFFICE_CEILING_HEIGHT], flat('#cfeaf7', 0.16), [x, OFFICE_CEILING_HEIGHT / 2, CENTRE_Z]);
  glass.rotation.y = Math.PI / 2;
  glass.renderOrder = 4;
  const skyline = decal([34, 14], glowing(skylineTexture()), [x - 7, 3.2, CENTRE_Z]);
  skyline.rotation.y = Math.PI / 2;

  return shadowless(
    group(
      ...posts,
      block([0.07, 0.08, DEPTH], frame, [x, 0.04, CENTRE_Z], 0.01),
      block([0.07, 0.1, DEPTH], frame, [x, OFFICE_CEILING_HEIGHT - 0.05, CENTRE_Z], 0.01),
      block([0.07, 0.05, DEPTH], frame, [x, 1.05, CENTRE_Z], 0.01),
      glass,
      skyline
    )
  );
}

function logoTexture() {
  return painted('office-logo', [768, 256], (context, width, height) => {
    const backdrop = context.createLinearGradient(0, 0, width, 0);
    backdrop.addColorStop(0, PALETTE.brandBlue);
    backdrop.addColorStop(1, PALETTE.brandCyan);
    context.fillStyle = backdrop;
    context.beginPath();
    context.roundRect(0, 0, width, height, 36);
    context.fill();
    context.fillStyle = '#ffffff';
    context.textBaseline = 'middle';
    context.font = 'bold 132px sans-serif';
    context.fillText('MP', 54, height / 2 + 6);
    context.font = '600 54px sans-serif';
    context.fillText('Transformation', 290, height / 2 - 22);
    context.font = '400 34px sans-serif';
    context.fillStyle = 'rgba(255, 255, 255, 0.85)';
    context.fillText('Learning Office', 292, height / 2 + 42);
  });
}

function walls(): Group {
  const paint = surface('#f6f3ee', { roughness: 0.95 });
  const slat = surface(PALETTE.oak, { roughness: 0.7 });
  const height = OFFICE_CEILING_HEIGHT;
  const slats: Mesh[] = [];
  for (let x = 2.75; x <= 5.3; x += 0.13) {
    slats.push(block([0.06, height - 0.2, 0.04], slat, [x, height / 2, OFFICE_BOUNDS.minZ + 0.02], 0.01));
  }

  const logo = decal([2.7, 0.9], glowing(logoTexture()), [7.6, 1.85, OFFICE_BOUNDS.minZ + 0.012]);
  const acoustic = [0, 1, 2, 3].map((index) =>
    block(
      [1.1, 1.5, 0.05],
      surface([PALETTE.brandNavy, '#5d7fb8', '#a9c4e8', PALETTE.brandCyan][index], { roughness: 1 }),
      [10.4 + index * 1.2, 1.6, OFFICE_BOUNDS.maxZ - 0.03],
      0.02
    )
  );

  return shadowless(
    group(
      block(
        [WIDTH + WALL_THICKNESS, height, WALL_THICKNESS],
        paint,
        [CENTRE_X, height / 2, OFFICE_BOUNDS.minZ - WALL_THICKNESS / 2],
        0.01
      ),
      block(
        [WIDTH + WALL_THICKNESS, height, WALL_THICKNESS],
        paint,
        [CENTRE_X, height / 2, OFFICE_BOUNDS.maxZ + WALL_THICKNESS / 2],
        0.01
      ),
      block(
        [WALL_THICKNESS, height, DEPTH],
        paint,
        [OFFICE_BOUNDS.maxX + WALL_THICKNESS / 2, height / 2, CENTRE_Z],
        0.01
      ),
      block([WIDTH, 0.1, 0.03], surface(PALETTE.graphite), [CENTRE_X, 0.05, OFFICE_BOUNDS.minZ + 0.015], 0.008),
      block([WIDTH, 0.1, 0.03], surface(PALETTE.graphite), [CENTRE_X, 0.05, OFFICE_BOUNDS.maxZ - 0.015], 0.008),
      block([0.03, 0.1, DEPTH], surface(PALETTE.graphite), [OFFICE_BOUNDS.maxX - 0.015, 0.05, CENTRE_Z], 0.008),
      ...slats,
      logo,
      ...acoustic
    )
  );
}

function ceiling(): Group {
  const panel = new Mesh(
    new PlaneGeometry(WIDTH, DEPTH),
    surface('#fbfaf7', { roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.42 })
  );
  panel.rotation.x = Math.PI / 2;
  panel.position.set(CENTRE_X, OFFICE_CEILING_HEIGHT, CENTRE_Z);
  const lights: Mesh[] = [];
  const glow = flat('#fffaf0');
  for (let x = OFFICE_BOUNDS.minX + 1.6; x < OFFICE_BOUNDS.maxX; x += 3) {
    for (let z = OFFICE_BOUNDS.minZ + 1.4; z < OFFICE_BOUNDS.maxZ; z += 2.4) {
      const strip = decal([1.5, 0.22], glow, [x, OFFICE_CEILING_HEIGHT - 0.006, z]);
      strip.rotation.x = Math.PI / 2;
      lights.push(strip);
    }
  }

  const structure = group(panel, ...lights);
  structure.name = 'office-ceiling';

  return structure;
}

function planter(height: number): Group {
  const leaf = surface(PALETTE.leaf, { roughness: 0.9 });
  const leafDark = surface(PALETTE.leafDark, { roughness: 0.9 });
  const fronds = [0, 1, 2, 3, 4, 5, 6, 7].map((index) => {
    const angle = (index / 8) * Math.PI * 2;
    const lift = height * (0.55 + (index % 3) * 0.16);

    return at(
      ball(0.16, index % 2 ? leaf : leafDark, [0, 0, 0], [1, 0.18, 1.7]),
      [Math.cos(angle) * 0.2, 0.5 + lift, Math.sin(angle) * 0.2],
      [0.55, -angle + Math.PI / 2, 0]
    );
  });

  return group(
    cylinder(0.22, 0.17, 0.5, surface(PALETTE.white, { roughness: 0.6 }), [0, 0.25, 0]),
    cylinder(0.025, 0.03, height, leafDark, [0, 0.5 + height / 2, 0]),
    ball(0.2, leaf, [0, 0.55 + height, 0], [1, 1.3, 1]),
    ...fronds,
    contactShadow(0.8, 0.8)
  );
}

function seat(index: number, isOccupied: boolean): Group {
  const screen = at(monitor(), [0, 0.74, -0.86]);
  screen.scale.setScalar(0.82);
  const keyboard = block([0.4, 0.02, 0.13], surface('#e9e4da', { roughness: 0.6 }), [0, 0.75, -0.52], 0.008);
  const occupant = isOccupied ? [seatedPerson(colleagueLook(index))] : [];
  const mug = cylinder(
    0.035,
    0.03,
    0.08,
    surface([PALETTE.coral, PALETTE.teal, PALETTE.mustard][index % 3]),
    [0.34, 0.78, -0.5]
  );

  return group(screen, keyboard, mug, chair(), ...occupant);
}

function workstationCluster(seed: number): Group {
  const top = surface(PALETTE.white, { roughness: 0.55 });
  const leg = surface(PALETTE.graphite, { roughness: 0.5, metalness: 0.2 });
  const legs = [-1.3, 0, 1.3].flatMap((x) =>
    [-0.62, 0.62].map((z) => block([0.05, 0.71, 0.05], leg, [x, 0.355, z], 0.01))
  );
  const seats = [
    at(seat(seed, true), [-0.7, 0, 1.02]),
    at(seat(seed + 1, seed % 2 === 0), [0.7, 0, 1.02]),
    at(seat(seed + 2, true), [-0.7, 0, -1.02], [0, Math.PI, 0]),
    at(seat(seed + 3, seed % 2 === 1), [0.7, 0, -1.02], [0, Math.PI, 0])
  ];

  return group(
    block([2.9, 0.035, 0.74], top, [0, 0.725, 0.39], 0.012),
    block([2.9, 0.035, 0.74], top, [0, 0.725, -0.39], 0.012),
    block([2.8, 0.42, 0.03], surface('#8fa7c7', { roughness: 1 }), [0, 0.95, 0], 0.012),
    ...legs,
    ...seats
  );
}

function meetingScreenTexture() {
  return painted('meeting-screen', [512, 288], (context, width, height) => {
    context.fillStyle = '#152046';
    context.fillRect(0, 0, width, height);
    context.fillStyle = PALETTE.brandCyan;
    context.fillRect(36, 40, 120, 12);
    context.fillStyle = '#ffffff';
    context.fillRect(36, 76, 300, 20);
    context.fillStyle = 'rgba(255, 255, 255, 0.5)';
    [118, 146, 174].forEach((y, index) => context.fillRect(36, y, 250 - index * 40, 10));
    context.fillStyle = PALETTE.brandBlue;
    context.beginPath();
    context.roundRect(370, 70, 106, 130, 12);
    context.fill();
    context.fillStyle = PALETTE.brandPink;
    context.beginPath();
    context.roundRect(36, 220, 130, 34, 17);
    context.fill();
  });
}

function meetingRoom(): Group {
  const frame = surface(PALETTE.graphite, { roughness: 0.5, metalness: 0.3 });
  const glass = flat('#d6eef8', 0.2);
  const westPanel = (fromZ: number, toZ: number) => {
    const pane = decal([toZ - fromZ, 2.6], glass, [11.6, 1.3, (fromZ + toZ) / 2]);
    pane.rotation.y = Math.PI / 2;
    pane.renderOrder = 4;

    return pane;
  };
  const southPane = decal([4, 2.6], glass, [13.6, 1.3, 2.2]);
  southPane.renderOrder = 4;
  const chairs = [-0.8, 0, 0.8].flatMap((x) => [
    at(chair(), [13.6 + x, 0, 0.95]),
    at(chair(), [13.6 + x, 0, -0.75], [0, Math.PI, 0])
  ]);

  return group(
    shadowless(
      group(
        westPanel(-2, 0.8),
        westPanel(1.9, 2.2),
        southPane,
        block([0.06, 2.6, 0.06], frame, [11.6, 1.3, 0.8], 0.01),
        block([0.06, 2.6, 0.06], frame, [11.6, 1.3, 1.9], 0.01),
        block([0.06, 2.6, 0.06], frame, [11.6, 1.3, 2.2], 0.01),
        block([0.06, 0.08, 4.2], frame, [11.6, 2.62, 0.1], 0.01),
        block([4, 0.08, 0.06], frame, [13.6, 2.62, 2.2], 0.01),
        block([4, 0.06, 0.06], frame, [13.6, 0.03, 2.2], 0.01),
        block([1.9, 1.1, 0.05], surface(PALETTE.charcoal, { roughness: 0.5 }), [13.6, 1.6, -1.96], 0.02),
        decal([1.8, 1], glowing(meetingScreenTexture()), [13.6, 1.6, -1.93])
      )
    ),
    carpet(13.6, 0.1, 3.8, 4, '#c9d6e6'),
    block([2.6, 0.05, 1.05], surface(PALETTE.oak, { roughness: 0.6 }), [13.6, 0.73, 0.1], 0.03),
    block([0.5, 0.7, 0.5], surface(PALETTE.graphite), [13.6, 0.35, 0.1], 0.04),
    ...chairs,
    at(contactShadow(3.2, 1.8), [13.6, 0.02, 0.1])
  );
}

function sofa(color: string): Group {
  const fabric = surface(color, { roughness: 1 });

  return group(
    block([2.3, 0.36, 0.9], fabric, [0, 0.26, 0], 0.1),
    block([2.3, 0.62, 0.24], fabric, [0, 0.56, 0.36], 0.1),
    block([0.24, 0.5, 0.9], fabric, [-1.08, 0.42, 0], 0.09),
    block([0.24, 0.5, 0.9], fabric, [1.08, 0.42, 0], 0.09),
    block([0.5, 0.14, 0.4], surface(PALETTE.mustard, { roughness: 1 }), [-0.6, 0.5, 0.12], 0.06),
    block([0.5, 0.14, 0.4], surface(PALETTE.cream, { roughness: 1 }), [0.55, 0.5, 0.12], 0.06),
    contactShadow(2.8, 1.4)
  );
}

function armchair(color: string): Group {
  const fabric = surface(color, { roughness: 1 });

  return group(
    block([0.78, 0.34, 0.78], fabric, [0, 0.27, 0], 0.1),
    block([0.78, 0.5, 0.2], fabric, [0, 0.55, 0.3], 0.09),
    cylinder(0.03, 0.03, 0.12, surface(PALETTE.oakDark), [-0.3, 0.06, -0.3]),
    cylinder(0.03, 0.03, 0.12, surface(PALETTE.oakDark), [0.3, 0.06, -0.3]),
    contactShadow(1.1, 1.1)
  );
}

function pendant(x: number, z: number): Group {
  const shade = surface('#fff3d6', { emissive: '#ffd98a', emissiveIntensity: 0.7, roughness: 0.9 });

  return shadowless(
    group(
      cylinder(0.006, 0.006, 0.9, surface(PALETTE.charcoal), [x, OFFICE_CEILING_HEIGHT - 0.45, z]),
      cylinder(0.12, 0.26, 0.22, shade, [x, OFFICE_CEILING_HEIGHT - 1, z])
    )
  );
}

function lounge(): Group {
  const counterTop = surface(PALETTE.oak, { roughness: 0.6 });
  const machine = group(
    block([0.34, 0.42, 0.36], surface(PALETTE.charcoal, { roughness: 0.4 }), [0, 0.21, 0], 0.04),
    block([0.2, 0.05, 0.2], surface(PALETTE.steel, { metalness: 0.4, roughness: 0.3 }), [0, 0.03, 0.16], 0.01),
    ball(0.016, surface(PALETTE.brandCyan, { emissive: PALETTE.brandCyan, emissiveIntensity: 1 }), [0.1, 0.36, 0.185])
  );
  const cups = [0, 1, 2].map((index) =>
    cylinder(0.035, 0.03, 0.08, surface(PALETTE.white), [5.55 + index * 0.12, 0.99, 9.58])
  );

  return group(
    carpet(2.2, 8.2, 4.2, 3.2, '#d9dfe8'),
    at(sofa('#3f5f8f'), [2.2, 0, 9.35], [0, 0, 0]),
    at(armchair(PALETTE.teal), [0.25, 0, 8], [0, -Math.PI / 2, 0]),
    at(armchair(PALETTE.coral), [4.15, 0, 8], [0, Math.PI / 2, 0]),
    cylinder(0.5, 0.5, 0.04, counterTop, [2.2, 0.4, 8]),
    cylinder(0.05, 0.3, 0.38, surface(PALETTE.graphite), [2.2, 0.19, 8]),
    at(contactShadow(1.3, 1.3), [2.2, 0.016, 8]),
    block([0.26, 0.03, 0.2], surface(PALETTE.brandBlue), [2.1, 0.435, 8.05], 0.008),
    pendant(1.5, 8.3),
    pendant(2.9, 8.3),
    block([3.2, 0.9, 0.6], surface(PALETTE.white, { roughness: 0.6 }), [6.6, 0.45, 9.66], 0.02),
    block([3.3, 0.05, 0.66], counterTop, [6.6, 0.925, 9.66], 0.015),
    at(machine, [7.5, 0.95, 9.66], [0, Math.PI, 0]),
    ...cups,
    block([3.2, 0.04, 0.3], counterTop, [6.6, 1.75, 9.82], 0.012),
    at(contactShadow(3.6, 1), [6.6, 0.004, 9.5])
  );
}

function collabTable(): Group {
  const stool = (x: number, z: number) =>
    group(
      cylinder(0.17, 0.17, 0.05, surface(PALETTE.brandBlue, { roughness: 0.95 }), [x, 0.74, z]),
      cylinder(0.02, 0.02, 0.72, surface(PALETTE.graphite), [x, 0.36, z]),
      cylinder(0.18, 0.2, 0.03, surface(PALETTE.graphite), [x, 0.015, z])
    );

  return group(
    block([1.9, 0.05, 0.75], surface(PALETTE.oak, { roughness: 0.6 }), [0, 1.04, 0], 0.02),
    block([0.07, 1.02, 0.6], surface(PALETTE.graphite), [-0.8, 0.51, 0], 0.015),
    block([0.07, 1.02, 0.6], surface(PALETTE.graphite), [0.8, 0.51, 0], 0.015),
    stool(-0.5, 0.62),
    stool(0.5, 0.62),
    at(standingPerson(colleagueLook(11)), [-0.35, 0, -0.62], [0, Math.PI, 0]),
    at(standingPerson(colleagueLook(14)), [0.45, 0, -0.66], [0, Math.PI + 0.35, 0]),
    block([0.34, 0.02, 0.24], surface(PALETTE.steel, { metalness: 0.3, roughness: 0.4 }), [0.1, 1.075, -0.05], 0.006),
    contactShadow(2.4, 1.8)
  );
}

function bayPartition(): Group {
  return group(
    block([0.07, 1.25, 2.5], surface('#8fa7c7', { roughness: 1 }), [2.52, 0.625, -0.75], 0.02),
    block([0.1, 0.04, 2.56], surface(PALETTE.oak, { roughness: 0.6 }), [2.52, 1.27, -0.75], 0.012)
  );
}

export interface OfficeFloorBuild {
  model: Group;
  ceiling: Group;
  obstacles: FloorRect[];
}

/**
 * The shared open-plan office around the personal bay: shell, glass façade with a city view, colleague
 * workstations, a glass meeting room, a lounge with a pantry and a stand-up table. Returns the model, its ceiling
 * (so an overhead camera can hide it) and the floor rectangles a walking person cannot enter.
 */
export function buildOfficeFloor(): OfficeFloorBuild {
  const clusters: [number, number, number][] = [
    [6.2, 2.3, 0],
    [6.2, 6.4, 4],
    [10.3, 6.4, 8]
  ];
  const planters: [number, number, number][] = [
    [3.3, -1.55, 1.1],
    [8.9, -1.55, 0.9],
    [-1.85, 9.45, 1.2],
    [15.05, 9.45, 1],
    [15.05, 3, 0.9]
  ];
  const roof = ceiling();

  const model = group(
    floor(),
    walls(),
    glassFacade(),
    roof,
    bayPartition(),
    ...clusters.flatMap(([x, z, seed]) => [carpet(x, z, 3.6, 3.4, '#cfd8e6'), at(workstationCluster(seed), [x, 0, z])]),
    meetingRoom(),
    lounge(),
    at(collabTable(), [9.6, 0, 2.3]),
    ...planters.map(([x, z, height]) => at(planter(height), [x, 0, z]))
  );

  const obstacles: FloorRect[] = [
    rectAround(2.52, -0.75, 0.1, 1.3),
    ...clusters.map(([x, z]) => rectAround(x, z, 1.55, 1.42)),
    { minX: 11.5, maxX: 11.7, minZ: -2, maxZ: 0.8 },
    { minX: 11.5, maxX: 11.7, minZ: 1.9, maxZ: 2.3 },
    { minX: 11.6, maxX: 15.6, minZ: 2.1, maxZ: 2.3 },
    rectAround(13.6, 0.1, 1.45, 1.2),
    rectAround(2.2, 9.35, 1.25, 0.55),
    rectAround(0.25, 8, 0.45, 0.45),
    rectAround(4.15, 8, 0.45, 0.45),
    rectAround(2.2, 8, 0.5, 0.5),
    rectAround(6.6, 9.66, 1.7, 0.4),
    rectAround(9.6, 2.3, 1, 0.85),
    ...planters.map(([x, z]) => rectAround(x, z, 0.26, 0.26))
  ];

  return { model, ceiling: roof, obstacles };
}
