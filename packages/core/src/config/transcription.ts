import { getOmiAsrConfig } from './omiasr';

/** True when the transcribe worker has a speech recogniser: the in-house OmiASR or OpenAI Whisper. */
export function isSpeechRecognitionConfigured(): boolean {
  return getOmiAsrConfig() !== null || Boolean(process.env.OPENAI_API_KEY);
}
