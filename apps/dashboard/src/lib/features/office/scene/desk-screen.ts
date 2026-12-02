import type { CanvasTexture } from 'three';

import { PALETTE, painted } from './kit';

/** What the screen of the person's own desk monitor shows, with every word already translated. */
export interface OfficeDeskScreenContent {
  /** The small heading above the title, such as "Next today". */
  kicker: string;
  title: string;
  /** One line under the title: why this, and how long it takes. */
  detail: string;
  /** The call to action on the button, or null for no button. */
  action: string | null;
  kind: 'lesson' | 'practice' | 'done' | 'idle';
  /** Missions done and planned today, or null when there is no plan to show. */
  progress: { done: number; total: number } | null;
}

const TEXTURE_SIZE: [number, number] = [1024, 600];
const FONT_STACK = '"Be Vietnam Pro", system-ui, sans-serif';
const PADDING = 64;

/** The live screen texture of the person's own monitor; colleagues' monitors keep the painted illustration. */
export const deskScreenTexture = (): CanvasTexture => painted('desk-screen', TEXTURE_SIZE, () => undefined);

/** Splits `text` into at most `maxLines` lines that fit `maxWidth`, ending the last one with an ellipsis if cut. */
function wrapLines(context: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (context.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
      continue;
    }

    lines.push(current);
    current = word;
    if (lines.length === maxLines) break;
  }
  if (lines.length < maxLines && current) lines.push(current);

  const isCut = lines.join(' ').length < words.join(' ').length;
  if (isCut && lines.length) {
    let last = lines[lines.length - 1];
    while (last.length > 1 && context.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    lines[lines.length - 1] = `${last.trimEnd()}…`;
  }

  return lines;
}

function paintIcon(context: CanvasRenderingContext2D, kind: OfficeDeskScreenContent['kind'], x: number, y: number) {
  const size = 92;
  context.fillStyle = kind === 'done' ? '#10b981' : PALETTE.brandBlue;
  context.beginPath();
  context.roundRect(x, y, size, size, 24);
  context.fill();
  context.fillStyle = '#ffffff';
  context.strokeStyle = '#ffffff';
  context.lineWidth = 9;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  if (kind === 'done') {
    context.beginPath();
    context.moveTo(x + 24, y + 48);
    context.lineTo(x + 41, y + 64);
    context.lineTo(x + 70, y + 30);
    context.stroke();

    return;
  }

  if (kind === 'practice') {
    context.beginPath();
    context.arc(x + size / 2, y + 50, 24, Math.PI, 0);
    context.stroke();
    context.beginPath();
    context.roundRect(x + 16, y + 48, 16, 26, 6);
    context.roundRect(x + size - 32, y + 48, 16, 26, 6);
    context.fill();

    return;
  }

  context.beginPath();
  context.moveTo(x + 36, y + 26);
  context.lineTo(x + 36, y + 66);
  context.lineTo(x + 68, y + 46);
  context.closePath();
  context.fill();
}

/** Paints the screen of the person's own monitor; the caller re-renders the scene to show it. */
export function drawDeskScreen(content: OfficeDeskScreenContent): void {
  const texture = deskScreenTexture();
  const context = (texture.image as HTMLCanvasElement).getContext('2d')!;
  const [width, height] = TEXTURE_SIZE;

  const backdrop = context.createLinearGradient(0, 0, width, height);
  backdrop.addColorStop(0, '#17224a');
  backdrop.addColorStop(1, '#1f3f9a');
  context.fillStyle = backdrop;
  context.fillRect(0, 0, width, height);
  context.fillStyle = 'rgba(255, 255, 255, 0.07)';
  context.fillRect(0, 0, width, 56);
  context.fillStyle = PALETTE.brandCyan;
  context.beginPath();
  context.roundRect(PADDING - 24, 22, 92, 12, 6);
  context.fill();
  ['#ff5f57', '#febc2e', '#28c840'].forEach((colour, index) => {
    context.fillStyle = colour;
    context.beginPath();
    context.arc(width - 100 + index * 30, 28, 9, 0, Math.PI * 2);
    context.fill();
  });

  paintIcon(context, content.kind, PADDING, 104);

  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  context.font = `800 30px ${FONT_STACK}`;
  context.fillStyle = PALETTE.brandCyan;
  context.fillText(content.kicker.toUpperCase(), PADDING + 120, 140);

  context.font = `800 54px ${FONT_STACK}`;
  context.fillStyle = '#ffffff';
  const titleLines = wrapLines(context, content.title, width - PADDING * 2 - 120, 2);
  titleLines.forEach((line, index) => context.fillText(line, PADDING + 120, 206 + index * 64));

  const detailTop = 206 + titleLines.length * 64 + 8;
  context.font = `500 32px ${FONT_STACK}`;
  context.fillStyle = 'rgba(255, 255, 255, 0.78)';
  const [detail] = wrapLines(context, content.detail, width - PADDING * 2 - 120, 1);
  if (detail) context.fillText(detail, PADDING + 120, detailTop);

  if (content.action) {
    context.font = `700 34px ${FONT_STACK}`;
    const buttonWidth = context.measureText(content.action).width + 76;
    context.fillStyle = content.kind === 'done' ? '#10b981' : PALETTE.brandBlue;
    context.beginPath();
    context.roundRect(PADDING + 120, height - 170, buttonWidth, 70, 35);
    context.fill();
    context.fillStyle = '#ffffff';
    context.fillText(content.action, PADDING + 158, height - 123);
  }

  if (content.progress && content.progress.total > 0) {
    const barTop = height - 56;
    const barWidth = width - PADDING * 2;
    context.fillStyle = 'rgba(255, 255, 255, 0.18)';
    context.beginPath();
    context.roundRect(PADDING, barTop, barWidth, 16, 8);
    context.fill();
    context.fillStyle = PALETTE.brandCyan;
    context.beginPath();
    context.roundRect(
      PADDING,
      barTop,
      Math.max(16, (barWidth * content.progress.done) / content.progress.total),
      16,
      8
    );
    context.fill();
  }

  texture.needsUpdate = true;
}
