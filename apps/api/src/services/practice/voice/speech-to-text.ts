import { env } from '@cio/core/config/env';
import { getOmiAsrConfig } from '@cio/core/config/omiasr';

import { OmiAsrSpeechStream } from './omiasr-stream';
import { SonioxStream } from './soniox-stream';

export interface SpeechToTextCallbacks {
  onPartial: (text: string) => void;
  onUtterance: (text: string) => void;
  /** The engine refused the stream (bad credentials, config or quota); retrying would fail the same way. */
  onError: (message: string) => void;
  /** The stream dropped (timeout, network, server error); a new stream can pick up the next audio. */
  onDisconnect: (reason: string) => void;
}

/** A live speech-to-text stream fed 16 kHz S16LE mono audio. */
export interface SpeechToTextStream {
  start(): void;
  sendAudio(chunk: Buffer): void;
  /** Transcribes what was already sent, reports the last utterance and closes. */
  finish(): void;
  close(): void;
}

export function isSpeechToTextConfigured(): boolean {
  return getOmiAsrConfig() !== null || Boolean(env.SONIOX_API_KEY);
}

/**
 * The in-house OmiASR (the call agent's engine) when configured, else Soniox. `contextText` biases
 * Soniox towards the scenario's vocabulary; OmiASR has no equivalent. Null when neither is set.
 */
export function createSpeechToTextStream(
  contextText: string,
  callbacks: SpeechToTextCallbacks
): SpeechToTextStream | null {
  const omiAsr = getOmiAsrConfig();
  if (omiAsr) {
    return new OmiAsrSpeechStream(omiAsr, callbacks);
  }

  if (!env.SONIOX_API_KEY) {
    return null;
  }

  return new SonioxStream({
    apiKey: env.SONIOX_API_KEY,
    model: env.SONIOX_MODEL,
    maxEndpointDelayMs: env.SONIOX_MAX_ENDPOINT_DELAY_MS,
    contextText,
    ...callbacks
  });
}
