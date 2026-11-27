import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';

import OpenAI from 'openai';

import { normalizeWhisperLanguage, type TranscriptWordTiming } from '@cio/utils/functions';

/** OpenAI audio transcription file size limit (bytes). */
export const WHISPER_MAX_FILE_BYTES = 25 * 1024 * 1024;

export class AudioFileTooLargeError extends Error {
  readonly code = 'AUDIO_TOO_LARGE';

  constructor(readonly fileSizeBytes: number) {
    super(`Audio file ${fileSizeBytes} bytes exceeds Whisper limit of ${WHISPER_MAX_FILE_BYTES}`);
    this.name = 'AudioFileTooLargeError';
  }
}

export interface TranscriptionSegment {
  start: number;
  end: number;
  text: string;
}

export interface TranscribeAudioFileResult {
  language: string;
  durationSeconds: number;
  segments: TranscriptionSegment[];
  /** Empty unless `wordTimestamps` was requested. */
  words: TranscriptWordTiming[];
  fullText: string;
}

/**
 * Calls Whisper with verbose_json + segment timestamps, plus word timestamps when
 * `wordTimestamps` is set. Omit `language` for auto-detection; the API returns the
 * detected ISO 639-1 code.
 */
export async function transcribeAudioFile(params: {
  apiKey: string;
  localPath: string;
  language?: string;
  wordTimestamps?: boolean;
}): Promise<TranscribeAudioFileResult> {
  const fileStat = await stat(params.localPath);
  if (fileStat.size > WHISPER_MAX_FILE_BYTES) {
    throw new AudioFileTooLargeError(fileStat.size);
  }

  const client = new OpenAI({ apiKey: params.apiKey });
  const timestampGranularities: Array<'word' | 'segment'> = params.wordTimestamps ? ['word', 'segment'] : ['segment'];

  const response = await client.audio.transcriptions.create({
    file: createReadStream(params.localPath),
    model: 'whisper-1',
    response_format: 'verbose_json',
    timestamp_granularities: timestampGranularities,
    ...(params.language ? { language: params.language } : {})
  });

  const language = normalizeWhisperLanguage(response.language);
  const durationSeconds = response.duration ?? 0;
  const fullText = response.text?.trim() ?? '';

  const rawSegments = response.segments ?? [];
  const segments: TranscriptionSegment[] = rawSegments.map((seg) => ({
    start: seg.start,
    end: seg.end,
    text: seg.text.trim()
  }));

  const words: TranscriptWordTiming[] = (response.words ?? []).map((word) => ({
    word: word.word,
    start: word.start,
    end: word.end
  }));

  return { language, durationSeconds, segments, words, fullText };
}
