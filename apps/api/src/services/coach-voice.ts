import { env } from '@cio/core/config/env';
import { enforceTokenBalance } from '@cio/core/services/agent/usage';
import { AppError } from '@api/utils/errors';
import { assertCoachAccess } from './coach';
import { getPracticeAiSettings } from './practice/ai-settings';
import { SonioxStream, STT_SAMPLE_RATE } from './practice/voice/soniox-stream';
import { TtsStream } from './practice/voice/tts-stream';
import * as z from 'zod';

export const COACH_CLIP_SECONDS = 8;
const MAX_PCM_BYTES = STT_SAMPLE_RATE * 2 * COACH_CLIP_SECONDS;
export const ZCoachVoice = z.object({ audio: z.base64().max(Math.ceil(MAX_PCM_BYTES / 3) * 4) });

export async function transcribeCoachVoice(orgId: string, profileId: string, audio: string) {
  await assertCoachAccess(orgId, profileId);
  await enforceTokenBalance(orgId, profileId);
  const apiKey = env.SONIOX_API_KEY;
  if (!apiKey) throw new AppError('Coach microphone is unavailable', 'AI_NOT_CONFIGURED', 503);

  const pcm = Buffer.from(audio, 'base64');
  if (!pcm.length || pcm.length > MAX_PCM_BYTES || pcm.length % 2 !== 0) {
    throw new AppError('Invalid audio clip', 'VALIDATION_ERROR', 400);
  }

  return new Promise<string>((resolve, reject) => {
    const utterances: string[] = [];
    const fail = () => {
      clearTimeout(timeout);
      stream.close();
      reject(new AppError('Transcription unavailable', 'INTERNAL_ERROR', 502));
    };
    const timeout = setTimeout(fail, 12_000);
    const stream = new SonioxStream({
      apiKey,
      model: env.SONIOX_MODEL,
      maxEndpointDelayMs: env.SONIOX_MAX_ENDPOINT_DELAY_MS,
      contextText: '',
      onReady: () => {
        stream.sendAudio(pcm);
        stream.finish();
      },
      onFinished: () => {
        clearTimeout(timeout);
        stream.close();
        resolve(utterances.join(' ').slice(0, 2000));
      },
      onPartial: () => undefined,
      onUtterance: (utterance) => utterances.push(utterance),
      onError: fail,
      onDisconnect: fail
    });
    stream.start();
  });
}

export async function voiceCoachReply(orgId: string, text: string) {
  if (!env.TTS_URL || !env.TTS_TOKEN) return null;

  const { defaultVoice } = await getPracticeAiSettings(orgId);
  const voice = new TtsStream({ url: env.TTS_URL, token: env.TTS_TOKEN, voiceId: defaultVoice });
  const chunks: Buffer[] = [];
  let sampleRate = 0;
  let totalBytes = 0;
  const maxBytes = 1_600_000;
  try {
    await voice.speak(
      text.slice(0, 1000),
      (chunk) => {
        if (sampleRate && sampleRate !== chunk.sampleRate) return;

        sampleRate = chunk.sampleRate;
        totalBytes += chunk.pcm.length;
        if (totalBytes <= maxBytes) chunks.push(chunk.pcm);
      },
      () => totalBytes > maxBytes
    );
    return chunks.length && totalBytes <= maxBytes
      ? { pcm: Buffer.concat(chunks).toString('base64'), sampleRate }
      : null;
  } catch {
    return null;
  } finally {
    voice.close();
  }
}
