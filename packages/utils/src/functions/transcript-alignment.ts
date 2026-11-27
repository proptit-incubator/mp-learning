import type { TranscriptVttSegment } from './transcript-vtt';

export interface TranscriptWordTiming {
  word: string;
  start: number;
  end: number;
}

export interface ScriptAlignmentOptions {
  /** Cues longer than this are split, preferring a clause break near the middle. */
  maxCueChars?: number;
  /** Normalized script token → the normalized words the voice actually says for it (e.g. `9001` → `chín không không một`). */
  spokenForms?: Record<string, string[]>;
}

export interface ScriptAlignmentResult {
  segments: TranscriptVttSegment[];
  referenceTokenCount: number;
  matchedTokenCount: number;
}

export const DEFAULT_MAX_CUE_CHARS = 95;

const CUE_LEAD_IN_SECONDS = 0.15;
const MIN_CUE_START_GAP_SECONDS = 0.05;
const CUE_TAIL_SECONDS = 0.1;
const LAST_CUE_TAIL_SECONDS = 0.3;
const MIN_CUE_SECONDS = 0.6;
const MAX_CLAUSE_BREAK_OFFSET = 0.35;
const CLAUSE_DASHES = new Set(['–', '—']);
const MARKER_LINE = /^\[[^\]]*\]$/;

/** Lowercase, NFC, letters/digits/marks only — the form script tokens and recognised words are compared in. */
export function normalizeAlignmentToken(token: string): string {
  return token
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}_]/gu, '');
}

/**
 * Times every word of `script` against recognised `words` and groups them into caption cues.
 * Lines that are only a bracketed marker (`[Slide 2]`) are not narration and are dropped.
 * Displayed text always comes from the script; recognised words only supply timestamps, and
 * script words the recogniser missed are interpolated between their timed neighbours.
 */
export function alignScriptToWords(
  script: string,
  words: TranscriptWordTiming[],
  options: ScriptAlignmentOptions = {}
): ScriptAlignmentResult {
  const maxCueChars = options.maxCueChars ?? DEFAULT_MAX_CUE_CHARS;
  const spokenForms = normalizeSpokenForms(options.spokenForms ?? {});
  const tokenized = tokenizeScript(script, maxCueChars, spokenForms);

  if (tokenized.displayTokens.length === 0 || words.length === 0) {
    return { segments: [], referenceTokenCount: tokenized.referenceTokens.length, matchedTokenCount: 0 };
  }

  const hypothesisTokens = words.map((word) => normalizeAlignmentToken(word.word));
  const timings = timeDisplayTokens(tokenized, hypothesisTokens, words);
  const segments = tidyCueTimings(
    tokenized.cues.map((cue) => ({
      start: timings.starts[cue[0]],
      end: timings.ends[cue[cue.length - 1]],
      text: cue.map((index) => tokenized.displayTokens[index]).join(' ')
    }))
  );

  return {
    segments,
    referenceTokenCount: tokenized.referenceTokens.length,
    matchedTokenCount: timings.matchedTokenCount
  };
}

interface TokenizedScript {
  displayTokens: string[];
  referenceTokens: string[];
  referenceOwners: number[];
  cues: number[][];
}

function normalizeSpokenForms(spokenForms: Record<string, string[]>): Map<string, string[]> {
  const normalized = new Map<string, string[]>();
  for (const [token, spoken] of Object.entries(spokenForms)) {
    const spokenTokens = spoken.map(normalizeAlignmentToken).filter(Boolean);
    normalized.set(normalizeAlignmentToken(token), spokenTokens);
  }

  return normalized;
}

function splitScriptSentences(script: string): string[] {
  return script
    .normalize('NFC')
    .split(/\r?\n/)
    .filter((line) => !MARKER_LINE.test(line.trim()))
    .flatMap((line) => line.split(/(?<=[.!?…])\s+/))
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function tokenizeScript(script: string, maxCueChars: number, spokenForms: Map<string, string[]>): TokenizedScript {
  const tokenized: TokenizedScript = { displayTokens: [], referenceTokens: [], referenceOwners: [], cues: [] };

  for (const sentence of splitScriptSentences(script)) {
    const sentenceTokens = sentence.split(/\s+/).filter(Boolean);
    let cueStart = tokenized.displayTokens.length;

    for (const token of sentenceTokens) {
      const displayIndex = tokenized.displayTokens.length;
      tokenized.displayTokens.push(token);

      const normalized = normalizeAlignmentToken(token);
      const spoken = spokenForms.get(normalized) ?? (normalized ? [normalized] : []);
      for (const spokenToken of spoken) {
        tokenized.referenceTokens.push(spokenToken);
        tokenized.referenceOwners.push(displayIndex);
      }
    }

    for (const cueTokens of splitCue(sentenceTokens, maxCueChars)) {
      tokenized.cues.push(Array.from({ length: cueTokens.length }, (_, offset) => cueStart + offset));
      cueStart += cueTokens.length;
    }
  }

  return tokenized;
}

function splitCue(tokens: string[], maxCueChars: number): string[][] {
  const totalLength = tokens.join(' ').length;
  if (totalLength <= maxCueChars || tokens.length < 2) {
    return [tokens];
  }

  const isClauseBreak = (index: number) => /[,;:]$/.test(tokens[index]) || CLAUSE_DASHES.has(tokens[index + 1]);
  let breakIndex = closestBreakToMiddle(tokens, isClauseBreak);
  if (breakIndex === null || breakIndex.offset > totalLength * MAX_CLAUSE_BREAK_OFFSET) {
    const anyWordBreak = closestBreakToMiddle(tokens, () => true);
    if (breakIndex === null || (anyWordBreak && anyWordBreak.offset < breakIndex.offset)) {
      breakIndex = anyWordBreak;
    }
  }

  const splitAfter = breakIndex!.index;

  return [
    ...splitCue(tokens.slice(0, splitAfter + 1), maxCueChars),
    ...splitCue(tokens.slice(splitAfter + 1), maxCueChars)
  ];
}

function closestBreakToMiddle(
  tokens: string[],
  canBreakAfter: (index: number) => boolean
): { index: number; offset: number } | null {
  const halfway = tokens.join(' ').length / 2;
  let best: { index: number; offset: number } | null = null;
  let position = 0;

  for (let index = 0; index < tokens.length - 1; index++) {
    position += tokens[index].length + 1;
    if (!canBreakAfter(index)) continue;

    const offset = Math.abs(position - halfway);
    if (best === null || offset < best.offset) {
      best = { index, offset };
    }
  }

  return best;
}

function timeDisplayTokens(
  tokenized: TokenizedScript,
  hypothesisTokens: string[],
  words: TranscriptWordTiming[]
): { starts: number[]; ends: number[]; matchedTokenCount: number } {
  const tokenCount = tokenized.displayTokens.length;
  const starts: (number | null)[] = new Array(tokenCount).fill(null);
  const ends: (number | null)[] = new Array(tokenCount).fill(null);
  let matchedTokenCount = 0;

  for (const [referenceStart, hypothesisStart, size] of matchingBlocks(tokenized.referenceTokens, hypothesisTokens)) {
    for (let offset = 0; offset < size; offset++) {
      const owner = tokenized.referenceOwners[referenceStart + offset];
      const word = words[hypothesisStart + offset];
      const currentStart = starts[owner];
      const currentEnd = ends[owner];
      starts[owner] = currentStart === null ? word.start : Math.min(currentStart, word.start);
      ends[owner] = currentEnd === null ? word.end : Math.max(currentEnd, word.end);
      matchedTokenCount++;
    }
  }

  const previousTimed = new Array<number | null>(tokenCount).fill(null);
  const nextTimed = new Array<number | null>(tokenCount).fill(null);
  for (let index = 1; index < tokenCount; index++) {
    previousTimed[index] = starts[index - 1] !== null ? index - 1 : previousTimed[index - 1];
  }
  for (let index = tokenCount - 2; index >= 0; index--) {
    nextTimed[index] = starts[index + 1] !== null ? index + 1 : nextTimed[index + 1];
  }

  const timedStarts = [...starts];
  const timedEnds = [...ends];
  for (let index = 0; index < tokenCount; index++) {
    if (starts[index] !== null) continue;

    const previous = previousTimed[index];
    const next = nextTimed[index];
    let estimate: number;
    if (previous === null) {
      estimate = words[0].start;
    } else if (next === null) {
      estimate = ends[previous]!;
    } else {
      const fraction = (index - previous) / (next - previous);
      estimate = ends[previous]! + fraction * (starts[next]! - ends[previous]!);
    }

    timedStarts[index] = estimate;
    timedEnds[index] = estimate;
  }

  return { starts: timedStarts as number[], ends: timedEnds as number[], matchedTokenCount };
}

function tidyCueTimings(segments: TranscriptVttSegment[]): TranscriptVttSegment[] {
  const tidied = segments.map((segment) => ({ ...segment }));

  tidied.forEach((segment, index) => {
    segment.start = Math.max(0, segment.start - CUE_LEAD_IN_SECONDS);
    if (index > 0) {
      segment.start = Math.max(segment.start, tidied[index - 1].start + MIN_CUE_START_GAP_SECONDS);
    }
  });

  tidied.forEach((segment, index) => {
    const nextSegment = tidied[index + 1];
    if (nextSegment) {
      segment.end = Math.min(
        Math.max(segment.end + CUE_TAIL_SECONDS, segment.start + MIN_CUE_SECONDS),
        nextSegment.start
      );
    } else {
      segment.end = Math.max(segment.end + LAST_CUE_TAIL_SECONDS, segment.start + MIN_CUE_SECONDS);
    }
    segment.start = roundToCentiseconds(segment.start);
    segment.end = roundToCentiseconds(segment.end);
  });

  return tidied;
}

function roundToCentiseconds(seconds: number): number {
  return Math.round(seconds * 100) / 100;
}

/**
 * Ratcliff–Obershelp matching blocks (Python `difflib.SequenceMatcher(autojunk=False)`):
 * `[referenceIndex, hypothesisIndex, length]` triples in order, never crossing.
 */
function matchingBlocks(reference: string[], hypothesis: string[]): Array<[number, number, number]> {
  const hypothesisPositions = new Map<string, number[]>();
  hypothesis.forEach((token, index) => {
    const positions = hypothesisPositions.get(token);
    if (positions) {
      positions.push(index);
    } else {
      hypothesisPositions.set(token, [index]);
    }
  });

  const blocks: Array<[number, number, number]> = [];
  const pending: Array<[number, number, number, number]> = [[0, reference.length, 0, hypothesis.length]];

  while (pending.length > 0) {
    const [referenceLow, referenceHigh, hypothesisLow, hypothesisHigh] = pending.pop()!;
    const [referenceIndex, hypothesisIndex, size] = longestMatch(
      reference,
      hypothesisPositions,
      referenceLow,
      referenceHigh,
      hypothesisLow,
      hypothesisHigh
    );
    if (size === 0) continue;

    blocks.push([referenceIndex, hypothesisIndex, size]);
    if (referenceLow < referenceIndex && hypothesisLow < hypothesisIndex) {
      pending.push([referenceLow, referenceIndex, hypothesisLow, hypothesisIndex]);
    }
    if (referenceIndex + size < referenceHigh && hypothesisIndex + size < hypothesisHigh) {
      pending.push([referenceIndex + size, referenceHigh, hypothesisIndex + size, hypothesisHigh]);
    }
  }

  return blocks.sort((left, right) => left[0] - right[0] || left[1] - right[1]);
}

function longestMatch(
  reference: string[],
  hypothesisPositions: Map<string, number[]>,
  referenceLow: number,
  referenceHigh: number,
  hypothesisLow: number,
  hypothesisHigh: number
): [number, number, number] {
  let bestReference = referenceLow;
  let bestHypothesis = hypothesisLow;
  let bestSize = 0;
  let runLengths = new Map<number, number>();

  for (let referenceIndex = referenceLow; referenceIndex < referenceHigh; referenceIndex++) {
    const nextRunLengths = new Map<number, number>();
    for (const hypothesisIndex of hypothesisPositions.get(reference[referenceIndex]) ?? []) {
      if (hypothesisIndex < hypothesisLow) continue;
      if (hypothesisIndex >= hypothesisHigh) break;

      const runLength = (runLengths.get(hypothesisIndex - 1) ?? 0) + 1;
      nextRunLengths.set(hypothesisIndex, runLength);
      if (runLength > bestSize) {
        bestReference = referenceIndex - runLength + 1;
        bestHypothesis = hypothesisIndex - runLength + 1;
        bestSize = runLength;
      }
    }
    runLengths = nextRunLengths;
  }

  return [bestReference, bestHypothesis, bestSize];
}

/** `media_transcript.provider` for a transcript whose text was supplied rather than recognised. */
export const SCRIPT_TRANSCRIPT_PROVIDER = 'script';

/** `media_transcript.model` values under {@link SCRIPT_TRANSCRIPT_PROVIDER}. */
export const SCRIPT_TRANSCRIPT_MODEL = {
  unaligned: 'unaligned',
  aligned: 'whisper-1',
  vtt: 'vtt'
} as const;

/** True for a supplied script still waiting to be timed against the audio. */
export function isScriptAwaitingAlignment(transcript: { provider: string; model: string }): boolean {
  return transcript.provider === SCRIPT_TRANSCRIPT_PROVIDER && transcript.model === SCRIPT_TRANSCRIPT_MODEL.unaligned;
}

/** True for a supplied transcript that recognition must not replace. */
export function isFinalScriptTranscript(transcript: { provider: string; model: string }): boolean {
  return transcript.provider === SCRIPT_TRANSCRIPT_PROVIDER && !isScriptAwaitingAlignment(transcript);
}
