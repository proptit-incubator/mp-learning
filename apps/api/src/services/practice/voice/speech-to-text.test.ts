import { beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({
  OMIASR_ADDR: '' as string | undefined,
  OMIASR_TOKEN: '' as string | undefined,
  SONIOX_API_KEY: '' as string | undefined,
  SONIOX_MODEL: 'stt-rt-v6',
  SONIOX_MAX_ENDPOINT_DELAY_MS: 1500
}));

vi.mock('@cio/core/config/env', () => ({ env }));

const { createSpeechToTextStream, isSpeechToTextConfigured } = await import('./speech-to-text');
const { OmiAsrSpeechStream } = await import('./omiasr-stream');
const { SonioxStream } = await import('./soniox-stream');

const callbacks = { onPartial: vi.fn(), onUtterance: vi.fn(), onError: vi.fn(), onDisconnect: vi.fn() };

describe('practice speech-to-text engine', () => {
  beforeEach(() => {
    env.OMIASR_ADDR = '';
    env.OMIASR_TOKEN = '';
    env.SONIOX_API_KEY = '';
  });

  it('uses OmiASR when its address and token are set, even with a Soniox key', () => {
    env.OMIASR_ADDR = 'asr.internal:9000';
    env.OMIASR_TOKEN = 'token';
    env.SONIOX_API_KEY = 'soniox-key';

    expect(createSpeechToTextStream('CSKH', callbacks)).toBeInstanceOf(OmiAsrSpeechStream);
    expect(isSpeechToTextConfigured()).toBe(true);
  });

  it('uses OmiASR without a token, since the server may need none', () => {
    env.OMIASR_ADDR = 'asr.internal:9000';
    env.SONIOX_API_KEY = 'soniox-key';

    expect(createSpeechToTextStream('CSKH', callbacks)).toBeInstanceOf(OmiAsrSpeechStream);
  });

  it('falls back to Soniox when OmiASR has no address', () => {
    env.OMIASR_TOKEN = 'token';
    env.SONIOX_API_KEY = 'soniox-key';

    expect(createSpeechToTextStream('CSKH', callbacks)).toBeInstanceOf(SonioxStream);
    expect(isSpeechToTextConfigured()).toBe(true);
  });

  it('keeps the microphone off without either engine', () => {
    expect(createSpeechToTextStream('CSKH', callbacks)).toBeNull();
    expect(isSpeechToTextConfigured()).toBe(false);
  });
});
