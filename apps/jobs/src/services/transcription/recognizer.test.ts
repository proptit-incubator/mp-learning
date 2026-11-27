import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  recognizeOmiAsrPcm: vi.fn(),
  ffmpegRun: vi.fn(),
  readFile: vi.fn()
}));

vi.mock('../../config/env', () => ({ env: {} }));
vi.mock('../../utils/ffmpeg', () => ({ ffmpegRun: mocks.ffmpegRun }));
vi.mock('../../utils/storage', () => ({ safeUnlink: vi.fn() }));
vi.mock('node:fs/promises', () => ({ readFile: mocks.readFile }));
vi.mock('@cio/core/services/speech/omiasr', () => ({
  OMIASR_SAMPLE_RATE: 8000,
  OMIASR_BYTES_PER_SECOND: 16000,
  recognizeOmiAsrPcm: mocks.recognizeOmiAsrPcm
}));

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

  it('uses OmiASR without a token, since the server may need none', () => {
    const recognizer = resolveSpeechRecognizer(config({ OMIASR_ADDR: 'asr.internal:9000', OPENAI_API_KEY: 'sk-test' }));

    expect(recognizer).toMatchObject({ provider: 'omiasr' });
  });

  it('falls back to Whisper when OmiASR has no address', () => {
    const recognizer = resolveSpeechRecognizer(config({ OMIASR_TOKEN: 'token', OPENAI_API_KEY: 'sk-test' }));

    expect(recognizer).toMatchObject({ provider: 'openai', engine: 'whisper-1', timing: 'word' });
  });

  it('returns null without any recogniser', () => {
    expect(resolveSpeechRecognizer(config({}))).toBeNull();
  });
});

describe('OmiASR recogniser', () => {
  it('streams 8 kHz audio with a 0.3 s speech endpoint and returns its utterances in seconds', async () => {
    mocks.readFile.mockResolvedValue(Buffer.alloc(16000 * 30));
    mocks.recognizeOmiAsrPcm.mockResolvedValue([
      { status: 0, message: '', final: true, transcript: 'xin chào', segmentStart: 0, segmentLength: 5.76 },
      { status: 0, message: '', final: true, transcript: 'mờ bê tê', segmentStart: 5.76, segmentLength: 3.2 }
    ]);
    const recognizer = resolveSpeechRecognizer(config({ OMIASR_ADDR: 'asr.internal:9000' }))!;

    const recognition = await recognizer.recognize('/tmp/audio.mp3', { wordTimestamps: true });

    expect(mocks.ffmpegRun).toHaveBeenCalledWith(expect.arrayContaining(['-ar', '8000', '-f', 's16le']));
    expect(mocks.recognizeOmiAsrPcm).toHaveBeenCalledWith(
      { address: 'asr.internal:9000', token: '' },
      expect.any(Buffer),
      expect.stringMatching(/^lms_transcript_/),
      { speechTimeoutSeconds: 0.3 }
    );
    expect(recognition).toMatchObject({
      language: 'vi',
      durationSeconds: 30,
      words: [],
      segments: [
        { start: 0, end: 5.76, text: 'xin chào' },
        { start: 5.76, end: 8.96, text: 'mờ bê tê' }
      ]
    });
  });
});
