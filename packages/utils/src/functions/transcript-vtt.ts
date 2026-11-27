export interface TranscriptVttSegment {
  start: number;
  end: number;
  text: string;
}

function formatVttTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    seconds = 0;
  }

  const totalMs = Math.round(seconds * 1000);
  const hours = Math.floor(totalMs / 3_600_000);
  const minutes = Math.floor((totalMs % 3_600_000) / 60_000);
  const secs = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;

  const pad = (n: number, width: number) => n.toString().padStart(width, '0');

  return `${pad(hours, 2)}:${pad(minutes, 2)}:${pad(secs, 2)}.${pad(ms, 3)}`;
}

/**
 * Build a minimal WEBVTT caption file from transcript segment timestamps.
 */
export function segmentsToWebVtt(segments: TranscriptVttSegment[]): string {
  const lines = ['WEBVTT', ''];

  let cueIndex = 1;
  for (const segment of segments) {
    const text = segment.text.trim();
    if (!text) continue;

    const start = formatVttTime(segment.start);
    const end = formatVttTime(Math.max(segment.end, segment.start + 0.001));

    lines.push(String(cueIndex));
    lines.push(`${start} --> ${end}`);
    lines.push(text);
    lines.push('');
    cueIndex++;
  }

  return lines.join('\n');
}

const VTT_TIMESTAMP = /^(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{3})$/;

function parseVttTime(value: string): number | null {
  const match = VTT_TIMESTAMP.exec(value.trim());
  if (!match) return null;

  const [, hours = '0', minutes, seconds, millis] = match;

  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds) + Number(millis) / 1000;
}

/**
 * Reads the timed cues of a WEBVTT (or SRT-style) caption file. Cue text lines are joined with
 * spaces and inline tags are dropped; blocks without a valid timing line are skipped.
 */
export function parseWebVtt(vtt: string): TranscriptVttSegment[] {
  const segments: TranscriptVttSegment[] = [];
  const blocks = vtt
    .replace(/^﻿/, '')
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/);

  for (const block of blocks) {
    const lines = block.split('\n');
    const timingLineIndex = lines.findIndex((line) => line.includes('-->'));
    if (timingLineIndex === -1) continue;

    const [startText, endAndSettings = ''] = lines[timingLineIndex].split('-->');
    const start = parseVttTime(startText);
    const end = parseVttTime(endAndSettings.trim().split(/\s+/)[0] ?? '');
    const text = lines
      .slice(timingLineIndex + 1)
      .join(' ')
      .replace(/<[^>]*>/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (start === null || end === null || !text) continue;

    segments.push({ start, end, text });
  }

  return segments;
}
