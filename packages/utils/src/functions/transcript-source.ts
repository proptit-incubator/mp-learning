/** `media_transcript.provider` for a transcript whose words were supplied (script or VTT) rather than recognised. */
export const SCRIPT_TRANSCRIPT_PROVIDER = 'script';

/** `media_transcript.model` values under {@link SCRIPT_TRANSCRIPT_PROVIDER} that involve no recogniser. */
export const SCRIPT_TRANSCRIPT_MODEL = {
  unaligned: 'unaligned',
  vtt: 'vtt'
} as const;

export type SpeechTimingGranularity = 'word' | 'segment';

/** `media_transcript.model` of a script timed by `engine`, e.g. `whisper-1-word-align` or `omiasr-segment-align`. */
export function scriptAlignmentModel(engine: string, granularity: SpeechTimingGranularity): string {
  return `${engine}-${granularity}-align`;
}

const SPEECH_RECOGNITION_PROVIDERS = new Set(['openai', 'omiasr', 'assemblyai', 'deepgram']);

/**
 * Where a transcript's words came from: the supplied narration script, a supplied VTT,
 * a speech recogniser's own hearing, or a video platform's captions.
 */
export type TranscriptTextSource = 'script' | 'vtt' | 'speech_recognition' | 'platform_captions';

export function transcriptTextSource(transcript: { provider: string; model: string }): TranscriptTextSource {
  if (transcript.provider === SCRIPT_TRANSCRIPT_PROVIDER) {
    return transcript.model === SCRIPT_TRANSCRIPT_MODEL.vtt ? 'vtt' : 'script';
  }

  return SPEECH_RECOGNITION_PROVIDERS.has(transcript.provider) ? 'speech_recognition' : 'platform_captions';
}

/** True for a supplied script still waiting to be timed against the audio. */
export function isScriptAwaitingAlignment(transcript: { provider: string; model: string }): boolean {
  return transcript.provider === SCRIPT_TRANSCRIPT_PROVIDER && transcript.model === SCRIPT_TRANSCRIPT_MODEL.unaligned;
}

/** True for a supplied transcript that recognition must not replace. */
export function isFinalScriptTranscript(transcript: { provider: string; model: string }): boolean {
  return transcript.provider === SCRIPT_TRANSCRIPT_PROVIDER && !isScriptAwaitingAlignment(transcript);
}
