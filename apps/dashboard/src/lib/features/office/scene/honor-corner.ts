import type { Group } from 'three';

import {
  PALETTE,
  at,
  bake,
  block,
  clearBaked,
  contactShadow,
  cylinder,
  decal,
  glowing,
  group,
  painted,
  surface,
  type KitSurface
} from './kit';
import { OFFICE_HONOR_CORNER } from './office-plan';
import { colleagueLook, standingPerson } from './people';

export type OfficeHonorBoardKey = 'leaderboard' | 'departments';

export interface OfficeHonorBoardRow {
  rank: number;
  title: string;
  /** A smaller second line under the title, such as a person's department. */
  subtitle: string | null;
  xpLabel: string;
  isHighlighted: boolean;
}

/** What one board of the honour corner shows, with every word already translated. */
export interface OfficeHonorBoardContent {
  title: string;
  periodLabel: string;
  rows: OfficeHonorBoardRow[];
  /** Shown in place of the rows while there are none: still loading, failed, or nobody has EXP yet. */
  message: string;
}

/** Someone standing on the podium; `rank` is 1, 2 or 3. */
export interface OfficePodiumPerson {
  rank: number;
  /** Any stable number for the person; it picks their appearance. */
  lookSeed: number;
  name: string;
  xpLabel: string;
}

export interface OfficeHonorContent {
  title: string;
  leaderboard: OfficeHonorBoardContent;
  departments: OfficeHonorBoardContent;
  podium: OfficePodiumPerson[];
  /** Written on the plaque of a step nobody stands on. */
  emptyPlaque: string;
}

const BOARD_SIZE: [number, number] = [1024, 720];
const PLAQUE_SIZE: [number, number] = [512, 144];
const SIGN_SIZE: [number, number] = [1024, 128];
const FACE_WIDTH = 1.8;
const FACE_HEIGHT = (FACE_WIDTH * BOARD_SIZE[1]) / BOARD_SIZE[0];
const FRAME_BAR = 0.08;
const FRAME_DEPTH = 0.07;
const PLAQUE_WIDTH = 0.72;
const PLAQUE_HEIGHT = (PLAQUE_WIDTH * PLAQUE_SIZE[1]) / PLAQUE_SIZE[0];
const SIGN_WIDTH = 2.3;
const TIER_TRIM = 0.035;
const FONT_STACK = '"Be Vietnam Pro", system-ui, sans-serif';
const MEDAL_COLORS: Record<number, [string, string]> = {
  1: ['#ffe27a', '#c9921c'],
  2: ['#f1f4f8', '#9aa4b2'],
  3: ['#f3b483', '#a65f2e']
};
const TIER_METALS: Record<number, string> = { 1: PALETTE.gold, 2: '#c9d1dc', 3: '#c4824f' };
const ROW_TOP = 214;
const ROW_HEIGHT = 94;
const BOARD_TITLE_SIZE = 74;
const RAISED_ARM_ANGLE = 2.6;
const FIGURE_SCALE = 0.85;
const FIGURE_LABEL_HEIGHT = 1.64;

const boardTexture = (key: OfficeHonorBoardKey) => painted(`honor-board-${key}`, BOARD_SIZE, () => undefined);
const plaqueTexture = (rank: number) => painted(`honor-plaque-${rank}`, PLAQUE_SIZE, () => undefined);
const signTexture = () => painted('honor-sign', SIGN_SIZE, () => undefined);

function fitText(context: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (context.measureText(text).width <= maxWidth) return text;

  let fitted = text;
  while (fitted.length > 1 && context.measureText(`${fitted}…`).width > maxWidth) fitted = fitted.slice(0, -1);

  return `${fitted.trimEnd()}…`;
}

/** Sets the largest bold font, up to `size` pixels, at which `text` fits in `maxWidth`. */
function fitFont(context: CanvasRenderingContext2D, text: string, size: number, maxWidth: number): void {
  context.font = `800 ${size}px ${FONT_STACK}`;
  const width = context.measureText(text).width;
  if (width <= maxWidth) return;

  context.font = `800 ${Math.floor((size * maxWidth) / width)}px ${FONT_STACK}`;
}

function goldGradient(context: CanvasRenderingContext2D, top: number, bottom: number): CanvasGradient {
  const gradient = context.createLinearGradient(0, top, 0, bottom);
  gradient.addColorStop(0, '#fff1b0');
  gradient.addColorStop(0.55, '#f2c443');
  gradient.addColorStop(1, '#c28a1c');

  return gradient;
}

function paintPanel(context: CanvasRenderingContext2D, width: number, height: number): void {
  const wood = context.createLinearGradient(0, 0, width, height);
  wood.addColorStop(0, '#3a2516');
  wood.addColorStop(1, '#22150c');
  context.fillStyle = wood;
  context.fillRect(0, 0, width, height);

  context.strokeStyle = 'rgba(255, 220, 160, 0.05)';
  context.lineWidth = 2;
  for (let line = 0; line < 18; line += 1) {
    const y = (line + 0.5) * (height / 18);
    context.beginPath();
    context.moveTo(0, y);
    context.bezierCurveTo(width * 0.3, y + 6, width * 0.7, y - 6, width, y + 3);
    context.stroke();
  }

  context.strokeStyle = 'rgba(242, 196, 67, 0.55)';
  context.lineWidth = 3;
  context.strokeRect(18, 18, width - 36, height - 36);
}

function paintHeading(context: CanvasRenderingContext2D, content: OfficeHonorBoardContent, width: number): void {
  const title = `★ ${content.title.toUpperCase()} ★`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  fitFont(context, title, BOARD_TITLE_SIZE, width - 120);
  context.fillStyle = goldGradient(context, 50, 125);
  context.shadowColor = 'rgba(0, 0, 0, 0.45)';
  context.shadowBlur = 8;
  context.shadowOffsetY = 3;
  context.fillText(title, width / 2, 92);
  context.shadowColor = 'transparent';

  context.font = `600 28px ${FONT_STACK}`;
  const period = content.periodLabel.toUpperCase();
  const pillWidth = context.measureText(period).width + 48;
  context.fillStyle = 'rgba(242, 196, 67, 0.16)';
  context.beginPath();
  context.roundRect(width / 2 - pillWidth / 2, 138, pillWidth, 40, 20);
  context.fill();
  context.fillStyle = '#f6dd8a';
  context.fillText(period, width / 2, 159);

  context.fillStyle = 'rgba(242, 196, 67, 0.5)';
  context.fillRect(64, 196, width - 128, 2);
}

function paintMedal(context: CanvasRenderingContext2D, rank: number, centre: [number, number], radius: number): void {
  const [centreX, centreY] = centre;
  const [light, dark] = MEDAL_COLORS[rank] ?? ['#2f3d61', PALETTE.brandNavy];
  const fill = context.createRadialGradient(
    centreX - radius * 0.3,
    centreY - radius * 0.35,
    4,
    centreX,
    centreY,
    radius
  );
  fill.addColorStop(0, light);
  fill.addColorStop(1, dark);
  context.fillStyle = fill;
  context.beginPath();
  context.arc(centreX, centreY, radius, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = MEDAL_COLORS[rank] ? 'rgba(255, 255, 255, 0.6)' : 'rgba(242, 196, 67, 0.7)';
  context.lineWidth = 3;
  context.stroke();

  context.font = `800 ${Math.round(radius)}px ${FONT_STACK}`;
  context.textBaseline = 'middle';
  context.textAlign = 'center';
  context.fillStyle = MEDAL_COLORS[rank] ? '#2a1a0b' : '#f6dd8a';
  context.fillText(String(rank), centreX, centreY + 2);
}

function paintRow(context: CanvasRenderingContext2D, row: OfficeHonorBoardRow, top: number, width: number): void {
  const centreY = top + ROW_HEIGHT / 2;
  if (row.isHighlighted) {
    context.fillStyle = 'rgba(34, 195, 230, 0.16)';
    context.beginPath();
    context.roundRect(48, top + 6, width - 96, ROW_HEIGHT - 12, 18);
    context.fill();
  }

  paintMedal(context, row.rank, [112, centreY], 32);

  context.textBaseline = 'middle';
  context.textAlign = 'right';
  context.font = `700 36px ${FONT_STACK}`;
  context.fillStyle = goldGradient(context, centreY - 18, centreY + 18);
  context.fillText(row.xpLabel, width - 76, centreY + 2);
  const textWidth = width - 76 - context.measureText(row.xpLabel).width - 40 - 168;
  const titleY = row.subtitle ? centreY - 14 : centreY + 2;

  context.textAlign = 'left';
  context.font = `${row.rank <= 3 ? 700 : 600} 38px ${FONT_STACK}`;
  context.fillStyle = '#fbf3e2';
  context.fillText(fitText(context, row.title, textWidth), 168, titleY);

  if (row.subtitle) {
    context.font = `500 25px ${FONT_STACK}`;
    context.fillStyle = 'rgba(251, 243, 226, 0.62)';
    context.fillText(fitText(context, row.subtitle, textWidth), 168, centreY + 24);
  }
}

/** Paints one board's face; the caller re-renders the scene to show it. */
function drawBoard(key: OfficeHonorBoardKey, content: OfficeHonorBoardContent): void {
  const texture = boardTexture(key);
  const context = (texture.image as HTMLCanvasElement).getContext('2d')!;
  const [width, height] = BOARD_SIZE;
  context.clearRect(0, 0, width, height);
  paintPanel(context, width, height);
  paintHeading(context, content, width);

  if (content.rows.length) {
    content.rows.forEach((row, index) => paintRow(context, row, ROW_TOP + index * ROW_HEIGHT, width));
  } else {
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = `500 36px ${FONT_STACK}`;
    context.fillStyle = 'rgba(251, 243, 226, 0.75)';
    context.fillText(fitText(context, content.message, width - 160), width / 2, (ROW_TOP + height) / 2);
  }

  texture.needsUpdate = true;
}

function drawPlaque(rank: number, name: string | null, emptyLabel: string): void {
  const texture = plaqueTexture(rank);
  const context = (texture.image as HTMLCanvasElement).getContext('2d')!;
  const [width, height] = PLAQUE_SIZE;
  context.clearRect(0, 0, width, height);
  context.fillStyle = PALETTE.brandNavy;
  context.beginPath();
  context.roundRect(0, 0, width, height, 22);
  context.fill();
  context.strokeStyle = MEDAL_COLORS[rank][1];
  context.lineWidth = 6;
  context.beginPath();
  context.roundRect(6, 6, width - 12, height - 12, 18);
  context.stroke();

  paintMedal(context, rank, [78, height / 2], 42);

  context.textAlign = 'left';
  context.textBaseline = 'middle';
  context.font = name ? `700 40px ${FONT_STACK}` : `italic 500 34px ${FONT_STACK}`;
  context.fillStyle = name ? '#fbf3e2' : 'rgba(251, 243, 226, 0.6)';
  context.fillText(fitText(context, name ?? emptyLabel, width - 160), 140, height / 2 + 2);
  texture.needsUpdate = true;
}

function drawSign(title: string): void {
  const texture = signTexture();
  const context = (texture.image as HTMLCanvasElement).getContext('2d')!;
  const [width, height] = SIGN_SIZE;
  const text = title.toUpperCase();
  context.clearRect(0, 0, width, height);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  fitFont(context, text, 80, width - 40);
  context.fillStyle = goldGradient(context, 20, height - 20);
  context.fillText(text, width / 2, height / 2 + 4);
  texture.needsUpdate = true;
}

/** Repaints the boards, the sign and the step plaques; the caller re-renders the scene to show them. */
export function drawHonorCorner(content: OfficeHonorContent): void {
  drawBoard('leaderboard', content.leaderboard);
  drawBoard('departments', content.departments);
  drawSign(content.title);
  for (const tier of OFFICE_HONOR_CORNER.tiers) {
    const person = content.podium.find((candidate) => candidate.rank === tier.rank);
    drawPlaque(tier.rank, person?.name ?? null, content.emptyPlaque);
  }
}

/** A gilded board hanging on the honour wall, facing the lobby; its face is the texture `drawHonorCorner` paints. */
export function honorBoard(key: OfficeHonorBoardKey): Group {
  const gold = surface(PALETTE.gold, { roughness: 0.32, metalness: 0.6 });
  const backing = surface(PALETTE.walnut, { roughness: 0.6 });
  const lamp = surface('#ffcf7a', { emissive: '#ffcf7a', emissiveIntensity: 2.6, roughness: 0.6 });
  const outerWidth = FACE_WIDTH + FRAME_BAR * 2;
  const outerHeight = FACE_HEIGHT + FRAME_BAR * 2;
  const barZ = FRAME_DEPTH / 2;
  const face = decal([FACE_WIDTH, FACE_HEIGHT], glowing(boardTexture(key)), [0, 0, 0.045]);
  const spot = OFFICE_HONOR_CORNER[key];

  const board = group(
    block([outerWidth + 0.06, outerHeight + 0.06, 0.03], backing, [0, 0, 0.015], 0.01),
    block([outerWidth, FRAME_BAR, FRAME_DEPTH], gold, [0, (FACE_HEIGHT + FRAME_BAR) / 2, barZ], 0.015),
    block([outerWidth, FRAME_BAR, FRAME_DEPTH], gold, [0, -(FACE_HEIGHT + FRAME_BAR) / 2, barZ], 0.015),
    block([FRAME_BAR, FACE_HEIGHT, FRAME_DEPTH], gold, [-(FACE_WIDTH + FRAME_BAR) / 2, 0, barZ], 0.015),
    block([FRAME_BAR, FACE_HEIGHT, FRAME_DEPTH], gold, [(FACE_WIDTH + FRAME_BAR) / 2, 0, barZ], 0.015),
    block([outerWidth * 0.8, 0.025, 0.025], lamp, [0, outerHeight / 2 + 0.07, 0.09], 0.01),
    block([0.03, 0.03, 0.1], gold, [-outerWidth * 0.3, outerHeight / 2 + 0.07, 0.05], 0.008),
    block([0.03, 0.03, 0.1], gold, [outerWidth * 0.3, outerHeight / 2 + 0.07, 0.05], 0.008),
    face
  );
  board.traverse((part) => {
    part.castShadow = false;
  });
  board.userData.honorBoard = key;

  return at(board, [spot.x, spot.y, OFFICE_HONOR_CORNER.face], [0, Math.PI, 0]);
}

/** Where a board's floating label sits, just above the lamp over its frame. */
export function honorBoardLabel(key: OfficeHonorBoardKey): [number, number, number] {
  const spot = OFFICE_HONOR_CORNER[key];

  return [spot.x, spot.y + FACE_HEIGHT / 2 + FRAME_BAR + 0.2, OFFICE_HONOR_CORNER.face - 0.1];
}

/** Where the floating name of the person on a step sits, just above their head. */
export function podiumLabel(rank: number): [number, number, number] {
  const tier = OFFICE_HONOR_CORNER.tiers.find((candidate) => candidate.rank === rank)!;

  return [tier.x, tier.height + TIER_TRIM + FIGURE_LABEL_HEIGHT, OFFICE_HONOR_CORNER.podium.z];
}

function trophyCup(metal: KitSurface): Group {
  return group(
    block([0.12, 0.03, 0.12], surface(PALETTE.walnut, { roughness: 0.6 }), [0, 0.015, 0], 0.008),
    cylinder(0.012, 0.02, 0.07, metal, [0, 0.065, 0]),
    cylinder(0.065, 0.028, 0.1, metal, [0, 0.15, 0]),
    cylinder(0.07, 0.07, 0.01, metal, [0, 0.2, 0])
  );
}

function podiumTier(tier: (typeof OFFICE_HONOR_CORNER.tiers)[number]): Group {
  const { podium, tierWidth, podiumDepth } = OFFICE_HONOR_CORNER;
  const metal = surface(TIER_METALS[tier.rank], { roughness: 0.3, metalness: 0.6 });
  const marble = surface('#f3efe6', { roughness: 0.55 });
  const plaque = decal([PLAQUE_WIDTH, PLAQUE_HEIGHT], glowing(plaqueTexture(tier.rank)), [
    tier.x,
    tier.height / 2,
    podium.z - podiumDepth / 2 - 0.004
  ]);
  plaque.rotation.y = Math.PI;
  const cupX = tier.x + (tier.rank === 2 ? 0.28 : -0.28);

  return group(
    block([tierWidth, tier.height, podiumDepth], marble, [tier.x, tier.height / 2, podium.z], 0.015),
    block(
      [tierWidth + 0.02, TIER_TRIM, podiumDepth + 0.02],
      metal,
      [tier.x, tier.height + TIER_TRIM / 2, podium.z],
      0.01
    ),
    at(trophyCup(metal), [cupX, tier.height + TIER_TRIM, podium.z - 0.24]),
    plaque
  );
}

/**
 * The fixed part of the honour corner: the navy feature wall with its cap, trim and lamp, the corner's sign and the
 * three-step podium with a plaque and a cup on each step. The boards and the people on the podium are separate.
 */
export function honorCornerModel(): Group {
  const { wall, face, sign, podium } = OFFICE_HONOR_CORNER;
  const length = wall.maxX - wall.minX;
  const centreX = (wall.minX + wall.maxX) / 2;
  const signFace = decal(
    [SIGN_WIDTH, (SIGN_WIDTH * SIGN_SIZE[1]) / SIGN_SIZE[0]],
    glowing(signTexture(), { transparent: true }),
    [sign.x, sign.y, face - 0.006]
  );
  signFace.rotation.y = Math.PI;

  const model = group(
    block(
      [length, wall.height, wall.thickness],
      surface(PALETTE.brandNavy, { roughness: 0.9 }),
      [centreX, wall.height / 2, wall.z],
      0.01
    ),
    block(
      [length + 0.06, 0.06, wall.thickness + 0.08],
      surface(PALETTE.oak, { roughness: 0.6 }),
      [centreX, wall.height + 0.03, wall.z],
      0.012
    ),
    block(
      [length, 0.04, wall.thickness + 0.01],
      surface(PALETTE.gold, { roughness: 0.32, metalness: 0.6 }),
      [centreX, 0.14, wall.z],
      0.008
    ),
    signFace,
    ...OFFICE_HONOR_CORNER.tiers.map(podiumTier),
    at(contactShadow(podium.maxX - podium.minX + 0.6, 1.3), [(podium.minX + podium.maxX) / 2, 0.004, podium.z])
  );
  model.traverse((part) => {
    part.castShadow = false;
  });

  return model;
}

/** Stands the given people on their steps of the podium, replacing whoever stood there before. */
export function placePodiumPeople(layer: Group, people: Pick<OfficePodiumPerson, 'rank' | 'lookSeed'>[]): void {
  clearBaked(layer);
  for (const person of people) {
    const tier = OFFICE_HONOR_CORNER.tiers.find((candidate) => candidate.rank === person.rank);
    if (!tier) continue;

    const figure = at(standingPerson(colleagueLook(person.lookSeed)), [
      tier.x,
      tier.height + TIER_TRIM,
      OFFICE_HONOR_CORNER.podium.z
    ]);
    figure.scale.setScalar(FIGURE_SCALE);
    if (person.rank === 1) {
      figure.getObjectByName('arm-left')!.rotation.z = -RAISED_ARM_ANGLE;
      figure.getObjectByName('arm-right')!.rotation.z = RAISED_ARM_ANGLE;
    }

    figure.traverse((part) => {
      part.castShadow = false;
    });
    layer.add(figure);
  }

  bake(layer);
}
