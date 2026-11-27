import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getJobStep: vi.fn(),
  getMediaJobById: vi.fn(),
  getMediaTranscriptByAsset: vi.fn(),
  updateMediaJob: vi.fn(),
  upsertJobStep: vi.fn(),
  upsertMediaTranscript: vi.fn(),
  transcribeAudioFile: vi.fn(),
  downloadObjectToTempFile: vi.fn(),
  uploadBufferToBucket: vi.fn(),
  stat: vi.fn(),
  env: { OPENAI_API_KEY: 'sk-test' as string | undefined }
}));

vi.mock('node:fs/promises', () => ({ stat: mocks.stat }));
vi.mock('@cio/db/queries', () => ({
  getJobStep: mocks.getJobStep,
  getMediaJobById: mocks.getMediaJobById,
  getMediaTranscriptByAsset: mocks.getMediaTranscriptByAsset,
  updateMediaJob: mocks.updateMediaJob,
  upsertJobStep: mocks.upsertJobStep,
  upsertMediaTranscript: mocks.upsertMediaTranscript
}));
vi.mock('../../config/env', () => ({ env: mocks.env }));
vi.mock('../../services/transcription/openai', () => ({
  AudioFileTooLargeError: class extends Error {},
  WHISPER_MAX_FILE_BYTES: 25 * 1024 * 1024,
  transcribeAudioFile: mocks.transcribeAudioFile
}));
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

const whisperResult = {
  language: 'vi',
  durationSeconds: 6,
  fullText: 'Chào mừng đến với MVT. Nhắn tin qua Zolo nhé.',
  segments: [{ start: 0, end: 6, text: 'Chào mừng đến với MVT. Nhắn tin qua Zolo nhé.' }],
  words: 'chào mừng đến với MVT nhắn tin qua Zolo nhé'
    .split(' ')
    .map((word, index) => ({ word, start: index * 0.5, end: index * 0.5 + 0.4 }))
};

describe('processTranscribeAudio', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.env.OPENAI_API_KEY = 'sk-test';
    mocks.getJobStep.mockImplementation(async (_domain: string, _runId: string, stepKey: string) =>
      stepKey === 'extract-audio' ? { result: { bucket: 'media', key: 'audio/a.mp3' } } : null
    );
    mocks.getMediaJobById.mockResolvedValue({ warnings: [], costCents: 0 });
    mocks.getMediaTranscriptByAsset.mockResolvedValue(null);
    mocks.downloadObjectToTempFile.mockResolvedValue('/tmp/whisper-input.mp3');
    mocks.stat.mockResolvedValue({ size: 1024 });
    mocks.transcribeAudioFile.mockResolvedValue(whisperResult);
  });

  it('stores what Whisper heard when no transcript was supplied', async () => {
    await processTranscribeAudio(payload);

    expect(mocks.transcribeAudioFile).toHaveBeenCalledWith(expect.objectContaining({ wordTimestamps: false }));
    expect(mocks.upsertMediaTranscript).toHaveBeenCalledWith(
      expect.objectContaining({ provider: 'openai', model: 'whisper-1', text: whisperResult.fullText })
    );
  });

  it('times a supplied script with word timestamps but keeps its exact words', async () => {
    mocks.getMediaTranscriptByAsset.mockResolvedValue({ provider: 'script', model: 'unaligned', text: SCRIPT });

    const result = await processTranscribeAudio(payload);

    expect(mocks.transcribeAudioFile).toHaveBeenCalledWith(expect.objectContaining({ wordTimestamps: true }));
    const stored = mocks.upsertMediaTranscript.mock.calls[0][0];
    expect(stored).toMatchObject({ provider: 'script', model: 'whisper-1', text: SCRIPT, language: 'vi' });
    expect(stored.segments.map((segment: { text: string }) => segment.text)).toEqual([
      'Chào mừng đến với MPT.',
      'Nhắn tin qua Zalo nhé.'
    ]);
    expect(result.provider).toBe('script');
  });

  it.each([
    ['an aligned script', 'whisper-1'],
    ['a supplied VTT', 'vtt']
  ])('leaves %s untouched on a re-transcription', async (_label, model) => {
    mocks.getMediaTranscriptByAsset.mockResolvedValue({ provider: 'script', model, text: SCRIPT });

    const result = await processTranscribeAudio(payload);

    expect(result.provider).toBe('skipped');
    expect(mocks.transcribeAudioFile).not.toHaveBeenCalled();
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

  it('fails rather than storing an untimed script when Whisper returns no words', async () => {
    mocks.getMediaTranscriptByAsset.mockResolvedValue({ provider: 'script', model: 'unaligned', text: SCRIPT });
    mocks.transcribeAudioFile.mockResolvedValue({ ...whisperResult, words: [] });

    await expect(processTranscribeAudio(payload)).rejects.toThrow(/no word timestamps/);
    expect(mocks.upsertMediaTranscript).not.toHaveBeenCalled();
  });
});
