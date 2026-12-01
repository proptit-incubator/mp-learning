import type { Group } from 'three';

import { WALL } from './geometry';
import { PALETTE, at, block, decal, glowing, group, painted, surface } from './kit';

/** What the learning activity panel at the person's desk shows, with every word already translated. */
export interface OfficeActivityContent {
  title: string;
  streak: number;
  streakLabel: string;
  isActiveToday: boolean;
  activeDaysLabel: string;
  /** The intensity 0 to 4 of each day, week by week from the oldest, Monday first; -1 for days still to come. */
  weeks: number[][];
  /** Shown in place of the record while there is none: still loading or failed. */
  message: string | null;
}

const TEXTURE_SIZE: [number, number] = [1024, 640];
const FACE_WIDTH = 0.86;
const FACE_HEIGHT = (FACE_WIDTH * TEXTURE_SIZE[1]) / TEXTURE_SIZE[0];
const FRAME_BAR = 0.04;
/** The middle of the free wall cells right of the monitor, in the bay's own coordinates. */
const PANEL_CENTRE: [number, number, number] = [0.88, 1.34, WALL.surfaceZ];
const FONT_STACK = '"Be Vietnam Pro", system-ui, sans-serif';
const LEVEL_OPACITY = [0.1, 0.35, 0.55, 0.78, 1];
const GRID_LEFT = 468;
const GRID_RIGHT = 980;
const GRID_TOP = 200;

const panelTexture = () => painted('activity-panel', TEXTURE_SIZE, () => undefined);

function paintFlame(context: CanvasRenderingContext2D, isLit: boolean): void {
  const [centreX, top, width, height] = [112, 196, 120, 150];
  const outer = context.createLinearGradient(0, top, 0, top + height);
  outer.addColorStop(0, isLit ? '#ffd36b' : '#9aa3b8');
  outer.addColorStop(1, isLit ? '#ff5a1f' : '#5d6680');
  context.fillStyle = outer;
  context.beginPath();
  context.moveTo(centreX, top);
  context.bezierCurveTo(
    centreX + width * 0.6,
    top + height * 0.35,
    centreX + width * 0.5,
    top + height,
    centreX,
    top + height
  );
  context.bezierCurveTo(
    centreX - width * 0.5,
    top + height,
    centreX - width * 0.55,
    top + height * 0.45,
    centreX - width * 0.12,
    top + height * 0.22
  );
  context.bezierCurveTo(
    centreX - width * 0.06,
    top + height * 0.42,
    centreX + width * 0.06,
    top + height * 0.36,
    centreX,
    top
  );
  context.fill();

  context.fillStyle = isLit ? 'rgba(255, 244, 200, 0.9)' : 'rgba(255, 255, 255, 0.25)';
  context.beginPath();
  context.moveTo(centreX, top + height * 0.48);
  context.bezierCurveTo(
    centreX + width * 0.28,
    top + height * 0.66,
    centreX + width * 0.22,
    top + height * 0.96,
    centreX,
    top + height * 0.96
  );
  context.bezierCurveTo(
    centreX - width * 0.22,
    top + height * 0.96,
    centreX - width * 0.26,
    top + height * 0.7,
    centreX,
    top + height * 0.48
  );
  context.fill();
}

function paintGrid(context: CanvasRenderingContext2D, weeks: number[][]): void {
  const step = (GRID_RIGHT - GRID_LEFT) / Math.max(weeks.length, 1);
  const cell = step * 0.8;
  weeks.forEach((week, weekIndex) => {
    week.forEach((level, weekday) => {
      if (level < 0) return;

      context.fillStyle = level === 0 ? 'rgba(255, 255, 255, 0.1)' : PALETTE.brandCyan;
      context.globalAlpha = level === 0 ? 1 : LEVEL_OPACITY[level];
      context.beginPath();
      context.roundRect(GRID_LEFT + weekIndex * step, GRID_TOP + weekday * step, cell, cell, cell * 0.22);
      context.fill();
    });
  });
  context.globalAlpha = 1;

  const legendTop = GRID_TOP + 7 * step + 22;
  LEVEL_OPACITY.forEach((opacity, level) => {
    context.fillStyle = level === 0 ? 'rgba(255, 255, 255, 0.1)' : PALETTE.brandCyan;
    context.globalAlpha = level === 0 ? 1 : opacity;
    context.beginPath();
    context.roundRect(GRID_RIGHT - (LEVEL_OPACITY.length - level) * step, legendTop, cell, cell, cell * 0.22);
    context.fill();
  });
  context.globalAlpha = 1;
}

/** Paints the activity panel's face; the caller re-renders the scene to show it. */
export function drawActivityPanel(content: OfficeActivityContent): void {
  const texture = panelTexture();
  const context = (texture.image as HTMLCanvasElement).getContext('2d')!;
  const [width, height] = TEXTURE_SIZE;
  const backdrop = context.createLinearGradient(0, 0, width, height);
  backdrop.addColorStop(0, '#17224a');
  backdrop.addColorStop(1, PALETTE.brandNavy);
  context.fillStyle = backdrop;
  context.fillRect(0, 0, width, height);

  context.textAlign = 'left';
  context.textBaseline = 'middle';
  context.font = `800 40px ${FONT_STACK}`;
  context.fillStyle = '#ffffff';
  context.fillText(content.title.toUpperCase(), 48, 72);
  context.fillStyle = PALETTE.brandCyan;
  context.fillRect(48, 108, 72, 6);

  if (content.message) {
    context.textAlign = 'center';
    context.font = `500 38px ${FONT_STACK}`;
    context.fillStyle = 'rgba(255, 255, 255, 0.75)';
    context.fillText(content.message, width / 2, height / 2 + 40);
    texture.needsUpdate = true;

    return;
  }

  paintFlame(context, content.isActiveToday);
  context.font = `800 132px ${FONT_STACK}`;
  context.fillStyle = content.isActiveToday ? '#ffb347' : '#ffffff';
  context.fillText(String(content.streak), 196, 266);
  context.font = `600 32px ${FONT_STACK}`;
  context.fillStyle = 'rgba(255, 255, 255, 0.8)';
  context.fillText(content.streakLabel, 52, 400);

  context.font = `700 34px ${FONT_STACK}`;
  context.fillStyle = PALETTE.brandCyan;
  context.fillText(content.activeDaysLabel, 52, 470);

  paintGrid(context, content.weeks);
  texture.needsUpdate = true;
}

/** The framed learning activity panel on the back wall of the person's own bay, in the bay's own coordinates. */
export function activityPanel(): Group {
  const frame = surface(PALETTE.oakDark, { roughness: 0.6 });
  const outerWidth = FACE_WIDTH + FRAME_BAR * 2;
  const face = decal([FACE_WIDTH, FACE_HEIGHT], glowing(panelTexture()), [0, 0, 0.032]);

  const panel = group(
    block([outerWidth, FACE_HEIGHT + FRAME_BAR * 2, 0.025], frame, [0, 0, 0.0125], 0.008),
    block([outerWidth, FRAME_BAR, 0.04], frame, [0, (FACE_HEIGHT + FRAME_BAR) / 2, 0.02], 0.01),
    block([outerWidth, FRAME_BAR, 0.04], frame, [0, -(FACE_HEIGHT + FRAME_BAR) / 2, 0.02], 0.01),
    block([FRAME_BAR, FACE_HEIGHT, 0.04], frame, [-(FACE_WIDTH + FRAME_BAR) / 2, 0, 0.02], 0.01),
    block([FRAME_BAR, FACE_HEIGHT, 0.04], frame, [(FACE_WIDTH + FRAME_BAR) / 2, 0, 0.02], 0.01),
    face
  );

  return at(panel, PANEL_CENTRE);
}
