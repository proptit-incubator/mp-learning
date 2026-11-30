import {
  AdditiveBlending,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RepeatWrapping,
  type Group
} from 'three';

import { chair } from './furniture';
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
  isLiteKit,
  LITE_LIGHTING,
  painted,
  paintedSurface,
  surface
} from './kit';
import { OFFICE_BAY_COLUMNS, OFFICE_BOUNDS, OFFICE_GAME_SPOTS, OFFICE_WING, type FloorRect } from './office-plan';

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
  const planks = new Mesh(new PlaneGeometry(WIDTH, DEPTH), paintedSurface(floorTexture(), 0.36));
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

function skylineTexture(key = 'office-skyline', hasSun = true) {
  return painted(key, [2048, 1024], (context, width, height) => {
    const sky = context.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#4f7fd0');
    sky.addColorStop(0.42, '#9cc3ee');
    sky.addColorStop(0.7, '#ffd9a6');
    sky.addColorStop(0.86, '#ffb877');
    sky.addColorStop(1, '#f59a6a');
    context.fillStyle = sky;
    context.fillRect(0, 0, width, height);

    const sunX = hasSun ? width * 0.62 : -width;
    const sunY = height * 0.7;
    const halo = context.createRadialGradient(sunX, sunY, 0, sunX, sunY, width * 0.42);
    halo.addColorStop(0, 'rgba(255, 250, 225, 1)');
    halo.addColorStop(0.08, 'rgba(255, 236, 190, 0.85)');
    halo.addColorStop(0.35, 'rgba(255, 205, 140, 0.32)');
    halo.addColorStop(1, 'rgba(255, 190, 120, 0)');
    context.fillStyle = halo;
    context.fillRect(0, 0, width, height);

    context.fillStyle = 'rgba(255, 244, 226, 0.75)';
    [
      [260, 250, 150, 26],
      [420, 300, 220, 22],
      [1180, 210, 260, 24],
      [1500, 330, 200, 20],
      [1760, 260, 170, 22]
    ].forEach(([x, y, cloudWidth, cloudHeight]) => {
      context.beginPath();
      context.ellipse(x, y, cloudWidth, cloudHeight, 0, 0, Math.PI * 2);
      context.fill();
    });

    const layers = [
      { base: 300, spread: 190, wall: ['#b9c4dd', '#e7c8b4'], light: 'rgba(255, 236, 200, 0.28)', seed: 3 },
      { base: 220, spread: 150, wall: ['#7f8fb4', '#c79f95'], light: 'rgba(255, 226, 170, 0.55)', seed: 11 },
      { base: 130, spread: 120, wall: ['#46557c', '#8c6a72'], light: 'rgba(255, 214, 140, 0.85)', seed: 19 }
    ];
    for (const layer of layers) {
      let cursor = -20;
      let index = layer.seed;
      while (cursor < width) {
        const towerWidth = 70 + ((index * 37) % 110);
        const towerHeight = layer.base + ((index * 53) % layer.spread);
        const top = height - towerHeight;
        const wall = context.createLinearGradient(0, top, 0, height);
        wall.addColorStop(0, layer.wall[0]);
        wall.addColorStop(1, layer.wall[1]);
        context.fillStyle = wall;
        context.fillRect(cursor, top, towerWidth, towerHeight);
        context.fillStyle = layer.light;
        for (let windowY = top + 14; windowY < height - 12; windowY += 22) {
          for (let windowX = cursor + 9; windowX < cursor + towerWidth - 12; windowX += 16) {
            if ((windowX * 7 + windowY * 13 + index) % 5 < 3) context.fillRect(windowX, windowY, 8, 11);
          }
        }

        cursor += towerWidth + 6 + ((index * 11) % 34);
        index += 1;
      }
    }
  });
}

function shaftTexture() {
  return painted('office-sun-shaft', [64, 256], (context, width, height) => {
    const fade = context.createLinearGradient(0, 0, 0, height);
    fade.addColorStop(0, 'rgba(255, 255, 255, 1)');
    fade.addColorStop(0.5, 'rgba(255, 255, 255, 0.4)');
    fade.addColorStop(1, 'rgba(255, 255, 255, 0)');
    context.fillStyle = fade;
    context.fillRect(0, 0, width, height);
    const sides = context.createLinearGradient(0, 0, width, 0);
    sides.addColorStop(0, 'rgba(0, 0, 0, 1)');
    sides.addColorStop(0.25, 'rgba(0, 0, 0, 0)');
    sides.addColorStop(0.75, 'rgba(0, 0, 0, 0)');
    sides.addColorStop(1, 'rgba(0, 0, 0, 1)');
    context.globalCompositeOperation = 'destination-out';
    context.fillStyle = sides;
    context.fillRect(0, 0, width, height);
  });
}

/** Where the low afternoon sun stands and what it points at; the light shafts follow the same direction. */
export const OFFICE_SUN = { from: LITE_LIGHTING.sunFrom, to: LITE_LIGHTING.sunTo };

/** Soft beams of light falling from each window pane to the floor, drawn as glowing sheets. */
function sunShafts(): Group {
  const material = new MeshBasicMaterial({
    map: shaftTexture(),
    color: '#ffd9a0',
    transparent: true,
    opacity: 0.2,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
    fog: false,
    toneMapped: false
  });
  const top = OFFICE_CEILING_HEIGHT - 0.12;
  const reach = top / (OFFICE_SUN.from[1] - OFFICE_SUN.to[1]);
  const alongX = (OFFICE_SUN.to[0] - OFFICE_SUN.from[0]) * reach;
  const alongZ = (OFFICE_SUN.to[2] - OFFICE_SUN.from[2]) * reach;
  const sheets: Mesh[] = [];
  for (let z = OFFICE_BOUNDS.minZ + 0.12; z < OFFICE_BOUNDS.maxZ - 1; z += 1.5) {
    const geometry = new BufferGeometry();
    const x = OFFICE_BOUNDS.minX;
    geometry.setAttribute(
      'position',
      new Float32BufferAttribute(
        [x, top, z, x, top, z + 1.26, x + alongX, 0.02, z + alongZ, x + alongX, 0.02, z + 1.26 + alongZ],
        3
      )
    );
    geometry.setAttribute('uv', new Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0], 2));
    geometry.setIndex([0, 2, 1, 1, 2, 3]);
    const sheet = new Mesh(geometry, material);
    sheet.renderOrder = 7;
    sheets.push(sheet);
  }

  return group(...sheets);
}

function glassFacade(): Group {
  const frame = surface(PALETTE.graphite, { roughness: 0.5, metalness: 0.3 });
  const x = OFFICE_BOUNDS.minX - 0.03;
  const posts: Mesh[] = [];
  for (let z = OFFICE_BOUNDS.minZ; z <= OFFICE_BOUNDS.maxZ + 0.01; z += 1.5) {
    posts.push(block([0.09, OFFICE_CEILING_HEIGHT, 0.09], frame, [x, OFFICE_CEILING_HEIGHT / 2, z], 0.01));
  }

  const glass = decal([DEPTH, OFFICE_CEILING_HEIGHT], flat('#dff1fb', 0.1), [x, OFFICE_CEILING_HEIGHT / 2, CENTRE_Z]);
  glass.rotation.y = Math.PI / 2;
  glass.renderOrder = 4;
  glass.visible = !isLiteKit();
  const view = glowing(skylineTexture());
  view.fog = false;
  const skyline = decal([44, 22], view, [x - 9, 4.4, CENTRE_Z]);
  skyline.rotation.y = Math.PI / 2;

  return group(
    ...posts,
    block([0.09, 0.08, DEPTH], frame, [x, 0.04, CENTRE_Z], 0.01),
    block([0.09, 0.12, DEPTH], frame, [x, OFFICE_CEILING_HEIGHT - 0.06, CENTRE_Z], 0.01),
    block([0.09, 0.06, DEPTH], frame, [x, 1.05, CENTRE_Z], 0.01),
    glass,
    skyline,
    ...(isLiteKit() ? [] : [sunShafts()])
  );
}

/**
 * A glazed wall along one long side of the office with the city beyond it. `outward` is +1 when the outside lies
 * toward +Z and -1 when it lies toward -Z.
 */
function sideFacade(z: number, fromX: number, toX: number, outward: 1 | -1): Group {
  const frame = surface(PALETTE.graphite, { roughness: 0.5, metalness: 0.3 });
  const length = toX - fromX;
  const centre = (fromX + toX) / 2;
  const line = z + outward * 0.03;
  const turn = outward > 0 ? Math.PI : 0;
  const posts: Mesh[] = [];
  for (let x = fromX; x <= toX + 0.01; x += 1.6) {
    posts.push(block([0.09, OFFICE_CEILING_HEIGHT, 0.09], frame, [x, OFFICE_CEILING_HEIGHT / 2, line], 0.01));
  }

  const glass = decal([length, OFFICE_CEILING_HEIGHT], flat('#dff1fb', 0.1), [centre, OFFICE_CEILING_HEIGHT / 2, line]);
  glass.rotation.y = turn;
  glass.renderOrder = 4;
  glass.visible = !isLiteKit();
  const city = skylineTexture(`office-skyline-side-${outward}`, false);
  city.wrapS = RepeatWrapping;
  city.repeat.set(Math.max(1, Math.round((length + 30) / 44)), 1);
  const view = glowing(city);
  view.fog = false;
  const skyline = decal([length + 30, 22], view, [centre, 4.4, z + outward * 9]);
  skyline.rotation.y = turn;

  return shadowless(
    group(
      ...posts,
      block([length, 0.08, 0.09], frame, [centre, 0.04, line], 0.01),
      block([length, 0.12, 0.09], frame, [centre, OFFICE_CEILING_HEIGHT - 0.06, line], 0.01),
      block([length, 0.06, 0.09], frame, [centre, 1.05, line], 0.01),
      glass,
      skyline
    )
  );
}

const BRAND_LOGO_URL = '/brand/mp-transformation-light.png';
const BRAND_LOGO_SIZE: [number, number] = [2048, 432];
const BRAND_LOGO_ASPECT = BRAND_LOGO_SIZE[0] / BRAND_LOGO_SIZE[1];

/** The light MP Transformation logo and slogan. It starts transparent; `drawBrandLogo` fills it once it loads. */
function logoTexture() {
  return painted('office-logo', BRAND_LOGO_SIZE, () => undefined);
}

/** Draws the logo artwork into its texture. Resolves when the texture is ready to show, or left blank on failure. */
function drawBrandLogo(): Promise<void> {
  const texture = logoTexture();
  const canvas = texture.image as HTMLCanvasElement;
  const artwork = new Image();
  artwork.src = BRAND_LOGO_URL;

  return artwork
    .decode()
    .then(() => {
      canvas.getContext('2d')!.drawImage(artwork, 0, 0, canvas.width, canvas.height);
      texture.needsUpdate = true;
    })
    .catch((error) => console.error('drawBrandLogo error:', error));
}

function brandLogo(width: number, position: [number, number, number]): Mesh {
  return decal([width, width / BRAND_LOGO_ASPECT], glowing(logoTexture(), { transparent: true }), position);
}

const FRONT_END_X = OFFICE_WING.startX;
const FRONT_LENGTH = FRONT_END_X - OFFICE_BOUNDS.minX;
const FRONT_CENTRE_X = (OFFICE_BOUNDS.minX + FRONT_END_X) / 2;

function warmLight(color = '#ffcf7a') {
  return surface(color, { emissive: color, emissiveIntensity: 2.6, roughness: 0.6 });
}

/** A planted wall panel: the living wall beside the reception. */
function greenWall(x: number, width: number): Group {
  const z = OFFICE_BOUNDS.minZ;
  const leaves = [PALETTE.leaf, PALETTE.leafDark, '#7cbf7f'].map((color) => surface(color, { roughness: 0.95 }));
  const columns = Math.max(2, Math.round(width / 0.35));
  const spacing = (width - 0.4) / (columns - 0.4);
  const tufts: Mesh[] = [];
  for (let row = 0; row < 5; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const offset = row % 2 ? 0.16 : 0;
      tufts.push(
        ball(
          0.2,
          leaves[(row * 2 + column) % leaves.length],
          [x - width / 2 + 0.2 + offset + column * spacing, 0.55 + row * 0.42, z + 0.12],
          [1, 0.9, 0.45]
        )
      );
    }
  }

  return shadowless(
    group(
      block([width, 2.3, 0.08], surface('#2c4a34', { roughness: 1 }), [x, 1.45, z + 0.04], 0.02),
      block([width + 0.12, 0.06, 0.14], surface(PALETTE.oak, { roughness: 0.6 }), [x, 2.63, z + 0.06], 0.02),
      ...tufts
    )
  );
}

/** The solid feature wall behind the reception, the end wall of the work floor and their trims. */
function walls(): Group {
  const paint = surface('#f6f3ee', { roughness: 0.95 });
  const slat = surface(PALETTE.oak, { roughness: 0.7 });
  const trim = surface(PALETTE.graphite);
  const height = OFFICE_CEILING_HEIGHT;
  const north = OFFICE_BOUNDS.minZ;
  const slats: Mesh[] = [];
  for (let x = 2.75; x <= 5.05; x += 0.13) {
    slats.push(block([0.06, height - 0.2, 0.04], slat, [x, height / 2, north + 0.02], 0.01));
  }

  const logo = brandLogo(3.6, [7.6, 1.95, north + 0.07]);

  return shadowless(
    group(
      block(
        [FRONT_LENGTH + WALL_THICKNESS, height, WALL_THICKNESS],
        paint,
        [FRONT_CENTRE_X, height / 2, north - WALL_THICKNESS / 2],
        0.01
      ),
      block(
        [WALL_THICKNESS, height, DEPTH],
        paint,
        [OFFICE_BOUNDS.maxX + WALL_THICKNESS / 2, height / 2, CENTRE_Z],
        0.01
      ),
      block([FRONT_LENGTH, 0.1, 0.03], trim, [FRONT_CENTRE_X, 0.05, north + 0.015], 0.008),
      block([0.03, 0.1, DEPTH], trim, [OFFICE_BOUNDS.maxX - 0.015, 0.05, CENTRE_Z], 0.008),
      block([4.4, 2.5, 0.04], surface(PALETTE.brandNavy, { roughness: 0.9 }), [7.6, 1.5, north + 0.03], 0.01),
      block([4.2, 0.03, 0.03], warmLight(), [7.6, 2.8, north + 0.06], 0.01),
      ...slats,
      logo
    )
  );
}

/** The reception counter in front of the brand wall. */
function reception(): Group {
  const z = OFFICE_BOUNDS.minZ + 1.5;
  const front = surface(PALETTE.walnut, { roughness: 0.45 });
  const top = surface(PALETTE.white, { roughness: 0.3 });
  const screen = at(block([0.5, 0.32, 0.03], surface(PALETTE.charcoal, { roughness: 0.4 }), [0, 0, 0], 0.01), [
    8.4,
    1.3,
    z - 0.05
  ]);

  return group(
    block([3.2, 1.05, 0.7], front, [7.6, 0.525, z], 0.04),
    block([3.34, 0.05, 0.82], top, [7.6, 1.075, z], 0.02),
    block([3, 0.025, 0.025], warmLight(), [7.6, 0.1, z + 0.36], 0.01),
    screen,
    block([0.06, 0.16, 0.03], surface(PALETTE.steel, { metalness: 0.4, roughness: 0.4 }), [8.4, 1.17, z - 0.05], 0.01),
    cylinder(0.11, 0.08, 0.2, surface(PALETTE.white, { roughness: 0.5 }), [6.6, 1.2, z]),
    ball(0.16, surface(PALETTE.leaf, { roughness: 0.9 }), [6.6, 1.42, z], [1, 1.1, 1]),
    at(planter(1.2), [5.45, 0, z - 0.95]),
    at(planter(1.2), [9.75, 0, z - 0.95]),
    at(contactShadow(3.8, 1.3), [7.6, 0.004, z])
  );
}

function ceiling(): Group {
  const panel = new Mesh(
    new PlaneGeometry(WIDTH, DEPTH),
    surface('#fbfaf7', { roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.2 })
  );
  panel.rotation.x = Math.PI / 2;
  panel.position.set(CENTRE_X, OFFICE_CEILING_HEIGHT, CENTRE_Z);
  const lights: Mesh[] = [];
  const glow = flat('#fffaf0');
  glow.color.multiplyScalar(3);
  for (let x = OFFICE_BOUNDS.minX + 1.6; x < OFFICE_BOUNDS.maxX; x += 3) {
    for (let z = OFFICE_BOUNDS.minZ + 1.4; z < OFFICE_BOUNDS.maxZ; z += 2.4) {
      const strip = decal([1.5, 0.22], glow, [x, OFFICE_CEILING_HEIGHT - 0.006, z]);
      strip.rotation.x = Math.PI / 2;
      lights.push(strip);
    }
  }

  const beam = surface(PALETTE.oak, { roughness: 0.7 });
  const beams: Mesh[] = [];
  for (let x = OFFICE_BOUNDS.minX + 3.1; x < OFFICE_BOUNDS.maxX; x += 3) {
    const baffle = block([0.09, 0.26, DEPTH - 0.1], beam, [x, OFFICE_CEILING_HEIGHT - 0.13, CENTRE_Z], 0.01);
    baffle.castShadow = false;
    beams.push(baffle);
  }

  const raft = shadowless(
    group(
      block(
        [5.4, 0.1, 4.6],
        surface(PALETTE.walnut, { roughness: 0.6 }),
        [0.3, OFFICE_CEILING_HEIGHT - 0.32, -1.8],
        0.03
      ),
      block([5, 0.03, 0.05], warmLight(), [0.3, OFFICE_CEILING_HEIGHT - 0.39, -4.02], 0.01),
      block([5, 0.03, 0.05], warmLight(), [0.3, OFFICE_CEILING_HEIGHT - 0.39, 0.42], 0.01),
      block(
        [4.2, 0.08, 1.6],
        surface(PALETTE.walnut, { roughness: 0.6 }),
        [7.6, OFFICE_CEILING_HEIGHT - 0.3, -2.7],
        0.03
      )
    )
  );
  const structure = group(panel, ...lights, ...beams, raft);
  structure.name = 'office-ceiling';

  return structure;
}

function planter(height: number): Group {
  const leaf = surface(PALETTE.leaf, { roughness: 0.9 });
  const leafDark = surface(PALETTE.leafDark, { roughness: 0.9 });
  const frondCount = isLiteKit() ? 4 : 8;
  const fronds = Array.from({ length: frondCount }, (_, index) => index).map((index) => {
    const angle = (index / frondCount) * Math.PI * 2;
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
  const shade = surface('#fff3d6', { emissive: '#ffd98a', emissiveIntensity: 2.4, roughness: 0.9 });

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
    block([0.34, 0.02, 0.24], surface(PALETTE.steel, { metalness: 0.3, roughness: 0.4 }), [0.1, 1.075, -0.05], 0.006),
    contactShadow(2.4, 1.8)
  );
}

/** The low screen on the +X side of a bay, in the bay's own coordinates. */
export function bayPartition(): Group {
  return group(
    block([0.07, 1.25, 2.5], surface('#8fa7c7', { roughness: 1 }), [2.52, 0.625, -0.75], 0.02),
    block([0.1, 0.04, 2.56], surface(PALETTE.oak, { roughness: 0.6 }), [2.52, 1.27, -0.75], 0.012)
  );
}

const WINDOW_PLANTERS: [number, number, number][] = OFFICE_BAY_COLUMNS.flatMap(
  (x, index): [number, number, number][] =>
    index % 2
      ? []
      : [
          [x + OFFICE_WING.bayWidth / 2 - 0.3, OFFICE_BOUNDS.minZ + 0.45, 1 + (index % 3) * 0.1],
          [x + OFFICE_WING.bayWidth / 2 - 0.3, OFFICE_BOUNDS.maxZ - 0.45, 0.9 + ((index + 1) % 3) * 0.1]
        ]
);

/**
 * The work floor: the spine walls the bays stand against, a carpet runner and plants along each window aisle, a
 * break-out hub between the blocks, and the wooden end wall.
 */
function workFloor(): Group {
  const paint = surface('#f1eee8', { roughness: 0.95 });
  const cap = surface(PALETTE.oak, { roughness: 0.6 });
  const wingLength = OFFICE_WING.endX - OFFICE_WING.startX;
  const wingCentre = OFFICE_WING.startX + wingLength / 2;
  const spines = OFFICE_WING.spines.flatMap(([from, to]) => [
    block([to - from, 2.76, 0.012], paint, [(from + to) / 2, 1.38, OFFICE_WING.spineZ], 0.004),
    block([to - from + 0.06, 0.05, 0.22], cap, [(from + to) / 2, 2.785, OFFICE_WING.spineZ], 0.012),
    block([0.14, 2.8, 0.34], cap, [from, 1.4, OFFICE_WING.spineZ], 0.02),
    block([0.14, 2.8, 0.34], cap, [to, 1.4, OFFICE_WING.spineZ], 0.02)
  ]);
  const hubs = OFFICE_WING.hubs.flatMap((x) => [
    carpet(x, OFFICE_WING.spineZ, 4, 8.6, '#2f3d61'),
    at(collabTable(), [x, 0, OFFICE_WING.spineZ], [0, Math.PI / 2, 0]),
    pendant(x, OFFICE_WING.spineZ - 1.6),
    pendant(x, OFFICE_WING.spineZ + 1.6),
    shadowless(at(planter(1.3), [x - 1.6, 0, OFFICE_WING.spineZ - 3.4])),
    shadowless(at(planter(1.3), [x + 1.6, 0, OFFICE_WING.spineZ + 3.4]))
  ]);
  const slat = surface(PALETTE.oak, { roughness: 0.7 });
  const slats: Mesh[] = [];
  for (let z = OFFICE_WING.spineZ - 1.4; z <= OFFICE_WING.spineZ + 1.4; z += 0.14) {
    slats.push(
      block(
        [0.04, OFFICE_CEILING_HEIGHT - 0.2, 0.06],
        slat,
        [OFFICE_BOUNDS.maxX - 0.02, OFFICE_CEILING_HEIGHT / 2, z],
        0.01
      )
    );
  }

  // One sign centred on each half of the end wall: the spine wall meets the end wall in the middle, so a single sign
  // there would be cut in half. They hang above the bay screens and clear of the bookshelves against the spine.
  const plaque = surface(PALETTE.brandNavy, { roughness: 0.9 });
  const halfCentres = [(OFFICE_BOUNDS.minZ + OFFICE_WING.spineZ) / 2, (OFFICE_WING.spineZ + OFFICE_BOUNDS.maxZ) / 2];
  const signs = halfCentres.flatMap((z) => {
    const sign = brandLogo(2.5, [OFFICE_BOUNDS.maxX - 0.045, 1.85, z]);
    sign.rotation.y = -Math.PI / 2;

    return [shadowless(block([0.03, 0.82, 2.9], plaque, [OFFICE_BOUNDS.maxX - 0.025, 1.85, z], 0.01)), sign];
  });

  return group(
    shadowless(group(...spines, ...slats)),
    ...signs,
    ...hubs,
    carpet(wingCentre, OFFICE_WING.northAisleZ, wingLength - 0.6, 2.2, '#c7d3e6'),
    carpet(wingCentre, OFFICE_WING.southAisleZ, wingLength - 0.6, 2.2, '#c7d3e6'),
    ...WINDOW_PLANTERS.map(([x, z, height]) => shadowless(at(planter(height), [x, 0, z])))
  );
}

function caroBoardTexture() {
  return painted('caro-board', [256, 256], (context, width, height) => {
    context.fillStyle = '#f4ead6';
    context.fillRect(0, 0, width, height);
    context.strokeStyle = '#8a6243';
    context.lineWidth = 2;
    for (let line = 0; line <= 12; line += 1) {
      const offset = 8 + (line * (width - 16)) / 12;
      context.beginPath();
      context.moveTo(offset, 8);
      context.lineTo(offset, height - 8);
      context.moveTo(8, offset);
      context.lineTo(width - 8, offset);
      context.stroke();
    }
  });
}

function gameTable(): Group {
  const stool = (z: number, color: string) =>
    group(
      cylinder(0.2, 0.2, 0.06, surface(color, { roughness: 0.95 }), [0, 0.47, z]),
      cylinder(0.025, 0.025, 0.44, surface(PALETTE.graphite), [0, 0.22, z]),
      cylinder(0.18, 0.2, 0.03, surface(PALETTE.graphite), [0, 0.015, z])
    );
  const board = new Mesh(new PlaneGeometry(0.7, 0.7), paintedSurface(caroBoardTexture(), 0.7));
  board.rotation.x = -Math.PI / 2;
  board.position.set(0, 0.772, 0);

  return group(
    block([0.9, 0.05, 0.9], surface(PALETTE.walnut, { roughness: 0.5 }), [0, 0.745, 0], 0.03),
    cylinder(0.06, 0.06, 0.7, surface(PALETTE.graphite), [0, 0.36, 0]),
    cylinder(0.3, 0.34, 0.03, surface(PALETTE.graphite), [0, 0.015, 0]),
    board,
    stool(0.78, PALETTE.brandBlue),
    stool(-0.78, PALETTE.coral),
    contactShadow(1.5, 2.2)
  );
}

function gameSignTexture() {
  return painted('game-sign', [512, 96], (context, width, height) => {
    context.fillStyle = PALETTE.brandNavy;
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#ffffff';
    context.font = 'bold 62px sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('MP  PLAY', width / 2, height / 2 + 4);
  });
}

/** The game corner in the middle of the open floor: two tables where colleagues play against each other. */
function gameCorner(): Group {
  const tables = Object.values(OFFICE_GAME_SPOTS).flatMap(({ x, z }) => [at(gameTable(), [x, 0, z]), pendant(x, z)]);
  const neon = surface('#ff4f9a', { emissive: '#ff4f9a', emissiveIntensity: 2.8, roughness: 0.5 });
  const stand = block([2.6, 0.9, 0.06], surface(PALETTE.brandNavy, { roughness: 0.9 }), [6.75, 1.25, 3.3], 0.03);
  stand.castShadow = false;

  return group(
    carpet(6.75, 5.2, 5.2, 4.2, '#2f3d61'),
    ...tables,
    stand,
    block([2.2, 0.035, 0.03], neon, [6.75, 1.52, 3.34], 0.012),
    block([2.2, 0.035, 0.03], neon, [6.75, 0.98, 3.34], 0.012),
    decal([2.1, 0.4], glowing(gameSignTexture()), [6.75, 1.25, 3.335]),
    block([0.06, 1.7, 0.06], surface(PALETTE.graphite), [5.5, 0.85, 3.3], 0.02),
    block([0.06, 1.7, 0.06], surface(PALETTE.graphite), [8, 0.85, 3.3], 0.02),
    at(planter(1.3), [9, 0, 6.9]),
    at(planter(1), [4.6, 0, 6.9])
  );
}

/** The welcome corner by the windows at the head of the office, where everyone arrives. */
function lobby(): Group {
  return group(
    carpet(0, 0, 4.2, 3.6, '#d9dfe8'),
    at(sofa('#3f5f8f'), [0, 0, -1.45], [0, Math.PI, 0]),
    at(armchair(PALETTE.teal), [-1.55, 0, 0.5], [0, -Math.PI / 2, 0]),
    at(armchair(PALETTE.mustard), [1.55, 0, 0.5], [0, Math.PI / 2, 0]),
    cylinder(0.5, 0.5, 0.04, surface(PALETTE.oak, { roughness: 0.6 }), [0, 0.4, 0.3]),
    cylinder(0.05, 0.3, 0.38, surface(PALETTE.graphite), [0, 0.19, 0.3]),
    at(contactShadow(1.3, 1.3), [0, 0.016, 0.3]),
    pendant(0, 0.3),
    at(planter(1.2), [-1.95, 0, 1.95]),
    at(planter(1), [2.05, 0, -1.6])
  );
}

export interface OfficeFloorBuild {
  model: Group;
  ceiling: Group;
  obstacles: FloorRect[];
  /** Settles once the brand logo artwork is drawn, so the scene can render it. */
  brandReady: Promise<void>;
}

function shifted(rects: FloorRect[], offsetZ: number): FloorRect[] {
  return rects.map((rect) => ({ ...rect, minZ: rect.minZ + offsetZ, maxZ: rect.maxZ + offsetZ }));
}

/**
 * The whole office floor. Arriving from the west windows, a person passes the lobby and the reception under the
 * brand wall, with the glass meeting room beyond and the lounge, pantry and game corner on the sunny side; the work
 * floor follows, glazed on both long sides. Returns the model, its ceiling (so an overhead camera can hide it) and
 * the floor rectangles a walking person cannot enter.
 */
export function buildOfficeFloor(): OfficeFloorBuild {
  const northShift = OFFICE_BOUNDS.minZ + 2;
  const southShift = OFFICE_BOUNDS.maxZ - 10;
  const planters: [number, number, number][] = [
    [-1.85, OFFICE_BOUNDS.maxZ - 0.55, 1.2],
    [15.05, OFFICE_BOUNDS.maxZ - 0.55, 1],
    [14.9, OFFICE_WING.spineZ, 1.1],
    [10.6, 7.2, 1.2]
  ];
  const roof = ceiling();

  const model = group(
    floor(),
    walls(),
    glassFacade(),
    sideFacade(OFFICE_BOUNDS.minZ, FRONT_END_X, OFFICE_BOUNDS.maxX, -1),
    sideFacade(OFFICE_BOUNDS.maxZ, OFFICE_BOUNDS.minX, OFFICE_BOUNDS.maxX, 1),
    roof,
    carpet(3.9, northShift - 0.2, 12.2, 3.9, '#e4e1da'),
    at(lobby(), [0, 0, northShift]),
    reception(),
    greenWall(10.6, 1.5),
    workFloor(),
    gameCorner(),
    at(
      group(
        shadowless(
          block(
            [WALL_THICKNESS, OFFICE_CEILING_HEIGHT, 4.2],
            surface('#f6f3ee', { roughness: 0.95 }),
            [15.66, OFFICE_CEILING_HEIGHT / 2, 0.1],
            0.01
          )
        ),
        meetingRoom()
      ),
      [0, 0, northShift]
    ),
    at(lounge(), [0, 0, southShift]),
    at(collabTable(), [9.6, 0, 2.3]),
    ...planters.map(([x, z, height]) => at(planter(height), [x, 0, z]))
  );

  const obstacles: FloorRect[] = [
    ...shifted(
      [
        rectAround(0, -1.45, 1.25, 0.55),
        rectAround(-1.55, 0.5, 0.45, 0.45),
        rectAround(1.55, 0.5, 0.45, 0.45),
        rectAround(0, 0.3, 0.5, 0.5),
        rectAround(-1.95, 1.95, 0.26, 0.26),
        rectAround(2.05, -1.6, 0.26, 0.26),
        { minX: 15.55, maxX: 15.78, minZ: -2, maxZ: 2.2 },
        { minX: 11.5, maxX: 11.7, minZ: -2, maxZ: 0.8 },
        { minX: 11.5, maxX: 11.7, minZ: 1.9, maxZ: 2.3 },
        { minX: 11.6, maxX: 15.6, minZ: 2.1, maxZ: 2.3 },
        rectAround(13.6, 0.1, 1.45, 1.2)
      ],
      northShift
    ),
    ...shifted(
      [
        rectAround(2.2, 9.35, 1.25, 0.55),
        rectAround(0.25, 8, 0.45, 0.45),
        rectAround(4.15, 8, 0.45, 0.45),
        rectAround(2.2, 8, 0.5, 0.5),
        rectAround(6.6, 9.66, 1.7, 0.4)
      ],
      southShift
    ),
    rectAround(7.6, OFFICE_BOUNDS.minZ + 1.5, 1.75, 0.5),
    rectAround(5.45, OFFICE_BOUNDS.minZ + 0.55, 0.26, 0.26),
    rectAround(9.75, OFFICE_BOUNDS.minZ + 0.55, 0.26, 0.26),
    ...WINDOW_PLANTERS.map(([x, z]) => rectAround(x, z, 0.26, 0.26)),
    ...OFFICE_WING.spines.map(([from, to]) => ({
      minX: from - 0.1,
      maxX: to + 0.1,
      minZ: OFFICE_WING.spineZ - 0.12,
      maxZ: OFFICE_WING.spineZ + 0.12
    })),
    ...OFFICE_WING.hubs.flatMap((x) => [
      rectAround(x, OFFICE_WING.spineZ, 0.85, 1),
      rectAround(x - 1.6, OFFICE_WING.spineZ - 3.4, 0.26, 0.26),
      rectAround(x + 1.6, OFFICE_WING.spineZ + 3.4, 0.26, 0.26)
    ]),
    ...Object.values(OFFICE_GAME_SPOTS).map(({ x, z }) => rectAround(x, z, 0.5, 0.95)),
    rectAround(6.75, 3.3, 1.35, 0.1),
    rectAround(9, 6.9, 0.26, 0.26),
    rectAround(4.6, 6.9, 0.26, 0.26),
    rectAround(9.6, 2.3, 1, 0.85),
    ...planters.map(([x, z]) => rectAround(x, z, 0.26, 0.26))
  ];

  const brandReady = drawBrandLogo();

  return { model, ceiling: roof, obstacles, brandReady };
}
