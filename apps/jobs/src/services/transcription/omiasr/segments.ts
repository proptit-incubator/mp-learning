import type { TranscriptionSegment } from '../openai';
import type { OmiAsrReply } from '@cio/core/services/speech/omiasr';

const MILLISECONDS_SLACK_FACTOR = 2;
const MILLISECONDS_SLACK_SECONDS = 5;

/**
 * Final replies become segments in arrival order; a trailing partial hypothesis (speech still open
 * when the stream closed) runs to the end of the audio. Timings are returned in seconds.
 */
export function omiAsrRepliesToSegments(replies: OmiAsrReply[], audioSeconds: number): TranscriptionSegment[] {
  const segments: TranscriptionSegment[] = [];
  let openPartial: OmiAsrReply | null = null;

  for (const reply of replies) {
    const text = reply.transcript.trim();
    if (reply.final) {
      openPartial = null;
      if (text) {
        segments.push({ start: reply.segmentStart, end: reply.segmentStart + reply.segmentLength, text });
      }
    } else {
      openPartial = text ? reply : null;
    }
  }

  const scale = secondsPerUnit(segments, audioSeconds);
  const scaled = segments.map((segment) => ({
    start: segment.start * scale,
    end: Math.min(segment.end * scale, audioSeconds),
    text: segment.text
  }));

  if (openPartial) {
    const partialStart = Math.min(openPartial.segmentStart * scale, audioSeconds);
    scaled.push({ start: partialStart, end: audioSeconds, text: openPartial.transcript.trim() });
  }

  return scaled.map((segment) => ({ ...segment, end: Math.max(segment.end, segment.start) }));
}

function secondsPerUnit(segments: TranscriptionSegment[], audioSeconds: number): number {
  const latestEnd = segments.reduce((latest, segment) => Math.max(latest, segment.end), 0);

  // streaming_voice.proto does not state the unit of segment_start/segment_length; values far past the audio are milliseconds.
  return latestEnd > audioSeconds * MILLISECONDS_SLACK_FACTOR + MILLISECONDS_SLACK_SECONDS ? 0.001 : 1;
}
