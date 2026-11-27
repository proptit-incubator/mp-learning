import { describe, expect, it, vi } from 'vitest';

vi.mock('../../config/env', () => ({ env: {} }));

const { resolveSpeechRecognizer } = await import('./recognizer');

type RecognizerConfig = Parameters<typeof resolveSpeechRecognizer>[0];

function config(values: Record<string, string>): RecognizerConfig {
  return values as unknown as RecognizerConfig;
}

describe('resolveSpeechRecognizer', () => {
  it('prefers the in-house OmiASR over Whisper', () => {
    const recognizer = resolveSpeechRecognizer(
      config({ OMIASR_ADDR: 'asr.internal:9000', OMIASR_TOKEN: 'token', OPENAI_API_KEY: 'sk-test' })
    );

    expect(recognizer).toMatchObject({ provider: 'omiasr', engine: 'omiasr', timing: 'segment' });
  });

  it('falls back to Whisper when OmiASR is not fully configured', () => {
    const recognizer = resolveSpeechRecognizer(config({ OMIASR_ADDR: 'asr.internal:9000', OPENAI_API_KEY: 'sk-test' }));

    expect(recognizer).toMatchObject({ provider: 'openai', engine: 'whisper-1', timing: 'word' });
  });

  it('returns null without any recogniser', () => {
    expect(resolveSpeechRecognizer(config({}))).toBeNull();
  });
});
