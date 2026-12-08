import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getJobStep: vi.fn(),
  getMediaJobById: vi.fn(),
  getMediaTranscriptByAsset: vi.fn(),
  updateMediaJob: vi.fn(),
  upsertJobStep: vi.fn(),
  upsertMediaTranscript: vi.fn(),
  recognize: vi.fn(),
  resolveSpeechRecognizer: vi.fn(),
  downloadObjectToTempFile: vi.fn(),
  uploadBufferToBucket: vi.fn()
}));

vi.mock('@cio/db/queries', () => ({
  getJobStep: mocks.getJobStep,
  getMediaJobById: mocks.getMediaJobById,
  getMediaTranscriptByAsset: mocks.getMediaTranscriptByAsset,
  updateMediaJob: mocks.updateMediaJob,
  upsertJobStep: mocks.upsertJobStep,
  upsertMediaTranscript: mocks.upsertMediaTranscript
}));
vi.mock('@cio/db/queries/agent', () => ({ getOrgContentLocale: vi.fn(async () => 'vi') }));
vi.mock('../../services/transcription/openai', () => ({ AudioFileTooLargeError: class extends Error {} }));
vi.mock('../../services/transcription/recognizer', () => ({ resolveSpeechRecognizer: mocks.resolveSpeechRecognizer }));
vi.mock('../../utils/storage', () => ({
  downloadObjectToTempFile: mocks.downloadObjectToTempFile,
  mediaBucket: () => 'media',
  safeUnlink: vi.fn(),
  uploadBufferToBucket: mocks.uploadBufferToBucket
}));
vi.mock('../../utils/cancel', () => ({
  errorMessage: (error: unknown) => String(error),
  throwIfCancelRequested: vi.fn()
}));
vi.mock('../../utils/logger', () => ({ log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const { processTranscribeAudio } = await import('./transcribe-audio');

const ORG_ID = '3f2504e0-4f89-11d3-9a0c-0305e82c3301';
const ASSET_ID = '9c858901-8a57-4791-81fe-4c455b099bc9';
const MEDIA_JOB_ID = 'b2f0a5d4-8c1e-4a6b-9d3f-2e7c8a1b4d5e';
const SCRIPT = 'Chào mừng đến với MPT. Nhắn tin qua Zalo nhé.';

const payload = {
  mediaJobId: MEDIA_JOB_ID,
  assetId: ASSET_ID,
  actorContext: { userId: null, organizationId: ORG_ID }
};

const HEARD = 'chào mừng đến với MVT nhắn tin qua Zolo nhé';

const whisper = { provider: 'openai', engine: 'whisper-1', timing: 'word', recognize: mocks.recognize };
const omiAsr = { provider: 'omiasr', engine: 'omiasr', timing: 'segment', recognize: mocks.recognize };

const wordTimedRecognition = {
  language: 'vi',
  durationSeconds: 6,
  text: HEARD,
  segments: [{ start: 0, end: 6, text: HEARD }],
  words: HEARD.split(' ').map((word, index) => ({ word, start: index * 0.5, end: index * 0.5 + 0.4 })),
  costCents: 1
};

const segmentTimedRecognition = {
  language: 'vi',
  durationSeconds: 6,
  text: HEARD,
  segments: [
    { start: 0.2, end: 2.4, text: 'chào mừng đến với MVT' },
    { start: 3, end: 5.6, text: 'nhắn tin qua Zolo nhé' }
  ],
  words: [],
  costCents: 0
};

describe('processTranscribeAudio', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.resolveSpeechRecognizer.mockReturnValue(whisper);
    mocks.getJobStep.mockImplementation(async (_domain: string, _runId: string, stepKey: string) =>
      stepKey === 'extract-audio' ? { result: { bucket: 'media', key: 'audio/a.mp3' } } : null
    );
    mocks.getMediaJobById.mockResolvedValue({ warnings: [], costCents: 0 });
    mocks.getMediaTranscriptByAsset.mockResolvedValue(null);
    mocks.downloadObjectToTempFile.mockResolvedValue('/tmp/whisper-input.mp3');
    mocks.recognize.mockResolvedValue(wordTimedRecognition);
  });

  it.each([
    ['Whisper', whisper, wordTimedRecognition],
    ['OmiASR', omiAsr, segmentTimedRecognition]
  ])(
    'stores what %s heard, labelled with its engine, when no transcript was supplied',
    async (_label, recognizer, recognition) => {
      mocks.resolveSpeechRecognizer.mockReturnValue(recognizer);
      mocks.recognize.mockResolvedValue(recognition);

      await processTranscribeAudio(payload);

      expect(mocks.recognize).toHaveBeenCalledWith(expect.any(String), { wordTimestamps: false, language: 'vi' });
      expect(mocks.upsertMediaTranscript).toHaveBeenCalledWith(
        expect.objectContaining({ provider: recognizer.provider, model: recognizer.engine, text: HEARD })
      );
    }
  );

  it.each([
    ['Whisper word timestamps', whisper, wordTimedRecognition, 'whisper-1-word-align'],
    ['OmiASR segments', omiAsr, segmentTimedRecognition, 'omiasr-segment-align']
  ])('times a supplied script with %s but keeps its exact words', async (_label, recognizer, recognition, model) => {
    mocks.resolveSpeechRecognizer.mockReturnValue(recognizer);
    mocks.recognize.mockResolvedValue(recognition);
    mocks.getMediaTranscriptByAsset.mockResolvedValue({ provider: 'script', model: 'unaligned', text: SCRIPT });

    const result = await processTranscribeAudio(payload);

    expect(mocks.recognize).toHaveBeenCalledWith(expect.any(String), { wordTimestamps: true, language: 'vi' });
    const stored = mocks.upsertMediaTranscript.mock.calls[0][0];
    expect(stored).toMatchObject({ provider: 'script', model, text: SCRIPT, language: 'vi' });
    expect(stored.segments.map((segment: { text: string }) => segment.text)).toEqual([
      'Chào mừng đến với MPT.',
      'Nhắn tin qua Zalo nhé.'
    ]);
    expect(result.provider).toBe('script');
  });

  it('skips with a warning when no recogniser is configured', async () => {
    mocks.resolveSpeechRecognizer.mockReturnValue(null);

    const result = await processTranscribeAudio(payload);

    expect(result.provider).toBe('skipped');
    expect(mocks.updateMediaJob).toHaveBeenCalledWith(MEDIA_JOB_ID, {
      warnings: ['transcription-skipped-no-recognizer']
    });
  });

  it.each([
    ['an aligned script', 'whisper-1'],
    ['a supplied VTT', 'vtt']
  ])('leaves %s untouched on a re-transcription', async (_label, model) => {
    mocks.getMediaTranscriptByAsset.mockResolvedValue({ provider: 'script', model, text: SCRIPT });

    const result = await processTranscribeAudio(payload);

    expect(result.provider).toBe('skipped');
    expect(mocks.recognize).not.toHaveBeenCalled();
    expect(mocks.upsertMediaTranscript).not.toHaveBeenCalled();
    expect(mocks.updateMediaJob).toHaveBeenCalledWith(MEDIA_JOB_ID, {
      warnings: ['transcription-skipped-supplied-transcript-kept']
    });
    expect(mocks.updateMediaJob).toHaveBeenCalledWith(MEDIA_JOB_ID, {
      status: 'completed',
      stage: 'done',
      progressPercent: 100
    });
  });

  it('fails rather than storing an untimed script when the recogniser heard nothing', async () => {
    mocks.getMediaTranscriptByAsset.mockResolvedValue({ provider: 'script', model: 'unaligned', text: SCRIPT });
    mocks.recognize.mockResolvedValue({ ...wordTimedRecognition, segments: [], words: [] });

    await expect(processTranscribeAudio(payload)).rejects.toThrow(/no speech timings/);
    expect(mocks.upsertMediaTranscript).not.toHaveBeenCalled();
  });
});
