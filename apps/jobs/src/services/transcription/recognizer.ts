import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { OmiAsrConfig } from '@cio/core/config/omiasr';
import { OMIASR_BYTES_PER_SECOND, OMIASR_SAMPLE_RATE, recognizeOmiAsrPcm } from '@cio/core/services/speech/omiasr';
import type { SpeechTimingGranularity, TranscriptWordTiming } from '@cio/utils/functions';

import { env } from '../../config/env';
import { ffmpegRun } from '../../utils/ffmpeg';
import { safeUnlink } from '../../utils/storage';
import { omiAsrRepliesToSegments } from './omiasr/segments';
import { transcribeAudioFile, type TranscriptionSegment } from './openai';

export interface SpeechRecognition {
  language: string;
  durationSeconds: number;
  text: string;
  segments: TranscriptionSegment[];
  /** Word timings when the engine provides them; empty for segment-timed engines. */
  words: TranscriptWordTiming[];
  costCents: number;
}

/**
 * A speech-to-text engine. Only acoustic models sit behind this interface: they turn audio into
 * text and timings, and nothing downstream rewrites that text with a language model.
 */
export interface SpeechRecognizer {
  /** `media_transcript.provider` for text this engine recognised. */
  provider: string;
  /** `media_transcript.model`, and the engine named in a script's alignment model. */
  engine: string;
  /** Finest timing `recognize` returns, which decides how a script is aligned. */
  timing: SpeechTimingGranularity;
  /** `language` is the ISO-639-1 code the audio is expected in; engines that know only one language ignore it. */
  recognize(localPath: string, options: { wordTimestamps: boolean; language?: string }): Promise<SpeechRecognition>;
}

/** TTS narration pauses only ~0.3 s between sentences; the call agent's 1 s endpoint merges a whole clip into one utterance. */
const TRANSCRIPT_SPEECH_TIMEOUT_SECONDS = 0.3;

function whisperCostCents(durationSeconds: number): number {
  return Math.ceil((durationSeconds / 60) * 0.6);
}

/** OpenAI `whisper-1`; throws `AudioFileTooLargeError` past the API's 25 MB upload limit. */
export function createWhisperRecognizer(apiKey: string): SpeechRecognizer {
  return {
    provider: 'openai',
    engine: 'whisper-1',
    timing: 'word',
    async recognize(localPath, options) {
      const whisper = await transcribeAudioFile({
        apiKey,
        localPath,
        wordTimestamps: options.wordTimestamps,
        language: options.language
      });
      const joinedText = whisper.segments
        .map((segment) => segment.text)
        .join(' ')
        .trim();

      return {
        language: whisper.language,
        durationSeconds: whisper.durationSeconds,
        text: whisper.fullText || joinedText,
        segments: whisper.segments,
        words: whisper.words,
        costCents: whisperCostCents(whisper.durationSeconds)
      };
    }
  };
}

async function decodeToOmiAsrPcm(localPath: string): Promise<Buffer> {
  const pcmPath = join(tmpdir(), `omiasr-${randomUUID()}.pcm`);
  try {
    await ffmpegRun([
      '-y',
      '-i',
      localPath,
      '-vn',
      '-ac',
      '1',
      '-ar',
      String(OMIASR_SAMPLE_RATE),
      '-acodec',
      'pcm_s16le',
      '-f',
      's16le',
      pcmPath
    ]);

    return await readFile(pcmPath);
  } finally {
    await safeUnlink(pcmPath);
  }
}

/**
 * The in-house OmiASR streaming recogniser on 8 kHz audio, with the call agent's settings except a
 * 0.3 s speech endpoint so utterances break at sentence pauses. It times whole utterances found by
 * its own voice activity detection, not words.
 */
export function createOmiAsrRecognizer(config: OmiAsrConfig): SpeechRecognizer {
  return {
    provider: 'omiasr',
    engine: 'omiasr',
    timing: 'segment',
    async recognize(localPath) {
      const pcm = await decodeToOmiAsrPcm(localPath);
      const audioSeconds = pcm.length / OMIASR_BYTES_PER_SECOND;
      const replies = await recognizeOmiAsrPcm(config, pcm, `lms_transcript_${randomUUID()}`, {
        speechTimeoutSeconds: TRANSCRIPT_SPEECH_TIMEOUT_SECONDS
      });
      const segments = omiAsrRepliesToSegments(replies, audioSeconds);
      const text = segments.map((segment) => segment.text).join(' ');

      // OmiASR recognises Vietnamese only and reports no language.
      return { language: 'vi', durationSeconds: audioSeconds, text, segments, words: [], costCents: 0 };
    }
  };
}

/** OmiASR when `OMIASR_ADDR` is set (`OMIASR_TOKEN` optional), else Whisper when `OPENAI_API_KEY` is, else null. */
export function resolveSpeechRecognizer(config: typeof env = env): SpeechRecognizer | null {
  if (config.OMIASR_ADDR) {
    return createOmiAsrRecognizer({ address: config.OMIASR_ADDR, token: config.OMIASR_TOKEN ?? '' });
  }

  if (config.OPENAI_API_KEY) {
    return createWhisperRecognizer(config.OPENAI_API_KEY);
  }

  return null;
}
