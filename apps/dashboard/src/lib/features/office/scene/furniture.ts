import type { Group } from 'three';

import { DESK } from './geometry';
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
  ring,
  surface
} from './kit';

const LEG_INSET = 0.08;

export function desk(): Group {
  const top = surface(PALETTE.oak, { roughness: 0.7 });
  const leg = surface(PALETTE.white, { roughness: 0.6 });
  const centreX = DESK.minX + DESK.width / 2;
  const centreZ = DESK.minZ + DESK.depth / 2;
  const legHeight = DESK.topY - 0.05;
  const legX = DESK.width / 2 - LEG_INSET;
  const legZ = DESK.depth / 2 - LEG_INSET;
  const legs = [
    [-legX, -legZ],
    [legX, -legZ],
    [-legX, legZ],
    [legX, legZ]
  ].map(([x, z]) => block([0.06, legHeight, 0.06], leg, [centreX + x, legHeight / 2, centreZ + z], 0.015));

  return group(
    block([DESK.width, 0.05, DESK.depth], top, [centreX, DESK.topY - 0.025, centreZ], 0.02),
    block([DESK.width - 0.24, 0.08, 0.03], leg, [centreX, DESK.topY - 0.1, DESK.minZ + 0.06], 0.01),
    ...legs,
    at(contactShadow(DESK.width + 0.3, DESK.depth + 0.4), [centreX, 0.004, centreZ])
  );
}

function screenTexture() {
  return painted('monitor-screen', [512, 300], (context, width, height) => {
    const backdrop = context.createLinearGradient(0, 0, width, height);
    backdrop.addColorStop(0, '#17224a');
    backdrop.addColorStop(1, '#1f3f9a');
    context.fillStyle = backdrop;
    context.fillRect(0, 0, width, height);
    context.fillStyle = 'rgba(255, 255, 255, 0.08)';
    context.fillRect(0, 0, width, 34);
    context.fillStyle = PALETTE.brandCyan;
    context.fillRect(18, 12, 54, 10);
    context.fillStyle = 'rgba(255, 255, 255, 0.92)';
    context.beginPath();
    context.roundRect(28, 62, 270, 150, 14);
    context.fill();
    context.fillStyle = PALETTE.brandBlue;
    context.beginPath();
    context.moveTo(142, 108);
    context.lineTo(142, 166);
    context.lineTo(192, 137);
    context.fill();
    context.fillStyle = 'rgba(255, 255, 255, 0.85)';
    [78, 112, 146].forEach((y, index) => {
      context.beginPath();
      context.roundRect(322, y, 160 - index * 26, 14, 7);
      context.fill();
    });
    context.fillStyle = 'rgba(255, 255, 255, 0.25)';
    context.beginPath();
    context.roundRect(28, 236, 454, 14, 7);
    context.fill();
    context.fillStyle = PALETTE.brandCyan;
    context.beginPath();
    context.roundRect(28, 236, 280, 14, 7);
    context.fill();
  });
}

export function monitor(): Group {
  const shell = surface(PALETTE.charcoal, { roughness: 0.5 });
  const stand = surface(PALETTE.steel, { roughness: 0.4, metalness: 0.3 });

  return group(
    block([0.82, 0.5, 0.04], shell, [0, 0.42, 0], 0.02),
    decal([0.77, 0.45], glowing(screenTexture()), [0, 0.42, 0.0215]),
    block([0.06, 0.2, 0.04], stand, [0, 0.11, -0.03], 0.01),
    block([0.3, 0.02, 0.18], stand, [0, 0.01, 0], 0.01),
    contactShadow(0.5, 0.3)
  );
}

export function workArea(): Group {
  const pad = surface(PALETTE.brandNavy, { roughness: 0.9 });
  const keys = surface(PALETTE.white, { roughness: 0.6 });
  const keyboard = group(
    block([0.46, 0.022, 0.16], surface('#e9e4da', { roughness: 0.6 }), [0, 0.016, 0], 0.01),
    ...[-0.045, 0, 0.045].map((z) => block([0.42, 0.012, 0.034], keys, [0, 0.03, z], 0.004))
  );

  return group(
    block([0.78, 0.006, 0.3], pad, [0, 0.003, 0], 0.003),
    at(keyboard, [-0.1, 0.006, 0]),
    ball(0.034, keys, [0.27, 0.022, 0.01], [1, 0.62, 1.5])
  );
}

export function headset(): Group {
  const metal = surface(PALETTE.steel, { roughness: 0.35, metalness: 0.4 });
  const dark = surface(PALETTE.charcoal, { roughness: 0.6 });
  const cushion = surface(PALETTE.brandBlue, { roughness: 0.9 });
  const band = ring(0.085, 0.014, dark, [0, 0.27, 0], Math.PI);
  const microphone = at(
    group(cylinder(0.006, 0.006, 0.12, dark), ball(0.014, dark, [0, -0.06, 0])),
    [0.1, 0.2, 0.05],
    [0.9, 0, 0.2]
  );

  return group(
    cylinder(0.07, 0.075, 0.016, metal, [0, 0.008, 0]),
    cylinder(0.01, 0.01, 0.3, metal, [0, 0.16, 0]),
    block([0.07, 0.016, 0.03], metal, [0, 0.31, 0], 0.006),
    band,
    cylinder(0.042, 0.042, 0.032, dark, [-0.092, 0.25, 0], 24).rotateZ(Math.PI / 2),
    cylinder(0.042, 0.042, 0.032, dark, [0.092, 0.25, 0], 24).rotateZ(Math.PI / 2),
    cylinder(0.034, 0.034, 0.012, cushion, [-0.07, 0.25, 0], 24).rotateZ(Math.PI / 2),
    cylinder(0.034, 0.034, 0.012, cushion, [0.07, 0.25, 0], 24).rotateZ(Math.PI / 2),
    microphone,
    contactShadow(0.22, 0.22)
  );
}

export function coffeeCup(): Group {
  const porcelain = surface(PALETTE.white, { roughness: 0.4 });
  const handle = ring(0.024, 0.007, porcelain, [0.05, 0.05, 0]);

  return group(
    cylinder(0.062, 0.05, 0.008, porcelain, [0, 0.004, 0]),
    cylinder(0.042, 0.034, 0.075, porcelain, [0, 0.046, 0]),
    cylinder(0.036, 0.036, 0.004, surface('#5a3a26', { roughness: 0.3 }), [0, 0.082, 0]),
    handle,
    contactShadow(0.18, 0.18)
  );
}

function calendarTexture() {
  return painted('desk-calendar', [128, 128], (context, width, height) => {
    context.fillStyle = PALETTE.paper;
    context.fillRect(0, 0, width, height);
    context.fillStyle = PALETTE.brandPink;
    context.fillRect(0, 0, width, 34);
    context.fillStyle = PALETTE.brandNavy;
    context.font = 'bold 64px sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(String(new Date().getDate()), width / 2, 84);
  });
}

export function deskCalendar(): Group {
  const card = surface(PALETTE.white, { roughness: 0.8 });
  const front = at(
    group(block([0.13, 0.13, 0.008], card), decal([0.118, 0.118], paintedSurface(calendarTexture()), [0, 0, 0.0045])),
    [0, 0.066, 0.02],
    [-0.32, 0, 0]
  );
  const back = at(block([0.13, 0.13, 0.008], card), [0, 0.066, -0.02], [0.32, 0, 0]);

  return group(
    front,
    back,
    block([0.14, 0.01, 0.09], surface(PALETTE.oakDark), [0, 0.005, 0], 0.004),
    contactShadow(0.2, 0.16)
  );
}

export function streakPlant(): Group {
  const leaf = surface(PALETTE.leaf, { roughness: 0.9 });
  const leafDark = surface(PALETTE.leafDark, { roughness: 0.9 });
  const leaves = [
    [0, 0.2, 0, 0.055, 1.7],
    [-0.045, 0.16, 0.02, 0.048, 1.4],
    [0.05, 0.17, -0.015, 0.046, 1.5],
    [0.01, 0.15, 0.05, 0.04, 1.3],
    [-0.02, 0.15, -0.05, 0.04, 1.3]
  ].map(([x, y, z, radius, stretch], index) => ball(radius, index % 2 ? leafDark : leaf, [x, y, z], [1, stretch, 1]));

  return group(
    cylinder(0.062, 0.046, 0.09, surface(PALETTE.white, { roughness: 0.5 }), [0, 0.045, 0]),
    cylinder(0.054, 0.054, 0.012, surface('#6b4a34'), [0, 0.088, 0]),
    ...leaves,
    contactShadow(0.2, 0.2)
  );
}

function noteTexture(key: string, color: string) {
  return painted(`note-${key}`, [64, 64], (context, width, height) => {
    context.fillStyle = color;
    context.fillRect(0, 0, width, height);
    context.fillStyle = 'rgba(30, 43, 78, 0.45)';
    [18, 30, 42].forEach((y, index) => context.fillRect(10, y, 44 - index * 10, 4));
  });
}

export function pinboard(): Group {
  const frame = surface(PALETTE.oakDark, { roughness: 0.7 });
  const pin = surface(PALETTE.brandPink, { roughness: 0.4 });
  const notes: [string, string, number, number, number][] = [
    ['yellow', '#ffe08a', -0.36, 0.17, 0.08],
    ['blue', '#bcd6ff', -0.08, 0.2, -0.06],
    ['pink', '#ffc4d8', 0.22, 0.16, 0.05],
    ['mint', '#bfeccf', -0.26, -0.14, -0.05],
    ['white', '#fffdf7', 0.06, -0.15, 0.07],
    ['cyan', '#bdeef7', 0.34, -0.13, -0.08]
  ];
  const pinned = notes.flatMap(([key, color, x, y, tilt]) => [
    at(decal([0.2, 0.2], paintedSurface(noteTexture(key, color)), [x, y, 0.031]), [x, y, 0.031], [0, 0, tilt]),
    ball(0.014, pin, [x, y + 0.075, 0.038])
  ]);

  return group(
    block([1.12, 0.74, 0.03], frame, [0, 0, 0.015], 0.015),
    block([1.04, 0.66, 0.012], surface(PALETTE.cork, { roughness: 1 }), [0, 0, 0.022], 0.006),
    ...pinned
  );
}

function trophy(height: number): Group {
  const gold = surface(PALETTE.gold, { roughness: 0.3, metalness: 0.55 });

  return group(
    block([0.11, 0.035, 0.11], surface(PALETTE.walnut, { roughness: 0.6 }), [0, 0.018, 0], 0.008),
    cylinder(0.012, 0.022, height * 0.4, gold, [0, 0.035 + height * 0.2, 0]),
    cylinder(0.06, 0.03, height * 0.5, gold, [0, 0.035 + height * 0.65, 0]),
    ring(0.04, 0.008, gold, [0.06, 0.035 + height * 0.68, 0]),
    ring(0.04, 0.008, gold, [-0.06, 0.035 + height * 0.68, 0])
  );
}

function certificateTexture() {
  return painted('certificate', [128, 96], (context, width, height) => {
    context.fillStyle = PALETTE.paper;
    context.fillRect(0, 0, width, height);
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 4;
    context.strokeRect(6, 6, width - 12, height - 12);
    context.fillStyle = PALETTE.brandNavy;
    context.fillRect(30, 24, 68, 6);
    context.fillStyle = 'rgba(30, 43, 78, 0.4)';
    context.fillRect(22, 42, 84, 4);
    context.fillRect(34, 54, 60, 4);
    context.fillStyle = PALETTE.brandPink;
    context.beginPath();
    context.arc(width / 2, 74, 8, 0, Math.PI * 2);
    context.fill();
  });
}

export function trophyShelf(): Group {
  const wood = surface(PALETTE.oak, { roughness: 0.7 });
  const bracket = surface(PALETTE.white, { roughness: 0.6 });
  const certificate = at(
    group(
      block([0.3, 0.24, 0.02], surface(PALETTE.walnut, { roughness: 0.6 })),
      decal([0.26, 0.2], paintedSurface(certificateTexture()), [0, 0, 0.011])
    ),
    [0.36, 0.145, 0.06],
    [-0.12, 0, 0]
  );

  return group(
    block([1.12, 0.04, 0.22], wood, [0, 0, 0.11], 0.012),
    block([0.03, 0.12, 0.16], bracket, [-0.42, -0.07, 0.08], 0.008),
    block([0.03, 0.12, 0.16], bracket, [0.42, -0.07, 0.08], 0.008),
    at(trophy(0.26), [-0.36, 0.02, 0.11]),
    at(trophy(0.18), [-0.08, 0.02, 0.12]),
    certificate
  );
}

const BOOK_COLORS = [
  PALETTE.brandBlue,
  PALETTE.coral,
  PALETTE.mustard,
  PALETTE.teal,
  PALETTE.cream,
  PALETTE.brandNavy,
  PALETTE.rose,
  PALETTE.leaf
];

function bookRow(seed: number, width: number): Group {
  const row = group();
  let cursor = -width / 2;
  let index = seed;

  while (cursor < width / 2 - 0.07) {
    const thickness = 0.04 + ((index * 7) % 4) * 0.012;
    const height = 0.22 + ((index * 5) % 5) * 0.022;
    const isLeaning = index % 6 === 5;
    const book = block(
      [thickness, height, 0.2],
      surface(BOOK_COLORS[index % BOOK_COLORS.length], { roughness: 0.85 }),
      [cursor + thickness / 2, height / 2, 0],
      0.006
    );
    if (isLeaning) book.rotation.z = -0.16;
    row.add(book);
    cursor += thickness + (isLeaning ? 0.03 : 0.004);
    index += 1;
  }

  return row;
}

export function bookshelf(): Group {
  const wood = surface(PALETTE.oak, { roughness: 0.75 });
  const width = 0.76;
  const depth = 0.32;
  const height = 1.8;
  const shelfHeights = [0.02, 0.46, 0.9, 1.34, height - 0.02];
  const shelves = shelfHeights.map((y) => block([width, 0.035, depth], wood, [0, y, 0], 0.008));
  const books = [0.46, 0.9, 1.34].map((y, index) => at(bookRow(index * 4 + 1, width - 0.12), [0, y + 0.018, 0.02]));
  const storageBox = block([0.3, 0.2, 0.24], surface(PALETTE.sand, { roughness: 0.95 }), [-0.14, 0.14, 0.02], 0.02);

  return group(
    block([0.035, height, depth], wood, [-width / 2 + 0.018, height / 2, 0], 0.008),
    block([0.035, height, depth], wood, [width / 2 - 0.018, height / 2, 0], 0.008),
    block(
      [width, height, 0.02],
      surface(PALETTE.oakDark, { roughness: 0.8 }),
      [0, height / 2, -depth / 2 + 0.01],
      0.006
    ),
    ...shelves,
    ...books,
    storageBox,
    block([0.2, 0.16, 0.2], surface(PALETTE.brandBlue, { roughness: 0.9 }), [0.2, 0.12, 0.02], 0.02),
    at(streakPlant(), [0.16, height, 0]),
    at(contactShadow(width + 0.3, depth + 0.4), [0, 0.004, 0.06])
  );
}

export function drawerCabinet(): Group {
  const body = surface(PALETTE.white, { roughness: 0.6 });
  const front = surface('#ece6da', { roughness: 0.6 });
  const handle = surface(PALETTE.oakDark, { roughness: 0.5 });
  const drawers = [0.1, 0.29, 0.48].flatMap((y) => [
    block([0.015, 0.16, 0.6], front, [-0.195, y, 0], 0.006),
    block([0.02, 0.02, 0.2], handle, [-0.21, y + 0.03, 0], 0.006)
  ]);
  const backpack = group(
    block([0.24, 0.3, 0.16], surface(PALETTE.brandBlue, { roughness: 0.95 }), [0, 0.15, 0], 0.05),
    block([0.18, 0.13, 0.05], surface(PALETTE.brandNavy, { roughness: 0.95 }), [0, 0.1, 0.09], 0.02),
    ring(0.04, 0.01, surface(PALETTE.brandNavy), [0, 0.31, 0])
  );

  return group(
    block([0.38, 0.6, 0.7], body, [0, 0.3, 0], 0.02),
    ...drawers,
    at(backpack, [0.02, 0.6, -0.08], [0, -0.5, 0]),
    at(contactShadow(0.6, 0.9), [0, 0.004, 0])
  );
}

function buddyFaceTexture() {
  return painted('buddy-face', [128, 80], (context, width, height) => {
    context.fillStyle = '#131a33';
    context.fillRect(0, 0, width, height);
    context.fillStyle = PALETTE.brandCyan;
    [40, 88].forEach((x) => {
      context.beginPath();
      context.roundRect(x - 9, 24, 18, 26, 9);
      context.fill();
    });
    context.strokeStyle = PALETTE.brandCyan;
    context.lineWidth = 4;
    context.lineCap = 'round';
    context.beginPath();
    context.arc(width / 2, 50, 12, 0.15 * Math.PI, 0.85 * Math.PI);
    context.stroke();
  });
}

export function buddy(): Group {
  const shell = surface(PALETTE.white, { roughness: 0.45 });
  const accent = surface(PALETTE.brandBlue, { roughness: 0.6 });
  const glow = surface(PALETTE.brandCyan, { emissive: PALETTE.brandCyan, emissiveIntensity: 0.9, roughness: 0.4 });
  const body = group(
    block([0.3, 0.26, 0.24], shell, [0, 0.33, 0], 0.09),
    block([0.14, 0.07, 0.01], accent, [0, 0.33, 0.121], 0.004),
    block([0.4, 0.3, 0.3], shell, [0, 0.66, 0], 0.11),
    decal([0.3, 0.19], glowing(buddyFaceTexture()), [0, 0.66, 0.151]),
    cylinder(0.008, 0.008, 0.1, accent, [0, 0.86, 0]),
    ball(0.028, glow, [0, 0.92, 0]),
    ball(0.05, accent, [-0.2, 0.36, 0], [0.8, 1.4, 0.8]),
    ball(0.05, accent, [0.2, 0.36, 0], [0.8, 1.4, 0.8]),
    cylinder(0.09, 0.05, 0.05, glow, [0, 0.16, 0])
  );
  body.name = 'buddy-body';
  const halo = decal([0.5, 0.5], flat(PALETTE.brandCyan, 0.18), [0, 0.006, 0]);
  halo.rotation.x = -Math.PI / 2;

  return group(body, halo, contactShadow(0.5, 0.5));
}

export function chair(): Group {
  const fabric = surface(PALETTE.brandBlue, { roughness: 0.95 });
  const frame = surface(PALETTE.graphite, { roughness: 0.5 });
  const casters = [0, 1, 2, 3, 4].map((index) => {
    const angle = (index / 5) * Math.PI * 2;
    const arm = at(
      block([0.26, 0.03, 0.045], frame, [0, 0, 0], 0.012),
      [Math.cos(angle) * 0.13, 0.07, Math.sin(angle) * 0.13],
      [0, -angle, 0]
    );
    const wheel = ball(0.032, frame, [Math.cos(angle) * 0.26, 0.032, Math.sin(angle) * 0.26]);

    return group(arm, wheel);
  });

  return group(
    block([0.52, 0.09, 0.5], fabric, [0, 0.5, 0], 0.04),
    block([0.48, 0.56, 0.08], fabric, [0, 0.88, 0.24], 0.04),
    block([0.06, 0.22, 0.04], frame, [0, 0.6, 0.27], 0.012),
    cylinder(0.028, 0.028, 0.36, frame, [0, 0.27, 0]),
    ...casters,
    contactShadow(0.8, 0.8)
  );
}

export function chairMat(): Group {
  const mat = cylinder(0.72, 0.72, 0.012, surface(PALETTE.sand, { roughness: 1 }), [0, 0.006, 0], 48);
  mat.castShadow = false;
  const rim = cylinder(0.6, 0.6, 0.014, surface('#d8c39c', { roughness: 1 }), [0, 0.006, 0], 48);
  rim.castShadow = false;

  return group(mat, rim);
}
