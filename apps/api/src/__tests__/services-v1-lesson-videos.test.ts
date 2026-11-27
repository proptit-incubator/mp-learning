import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getAssetById: vi.fn(),
  markAssetUploadComplete: vi.fn(),
  setAssetHlsStatus: vi.fn(),
  headVideoObject: vi.fn(),
  deleteVideoObject: vi.fn(),
  startMediaJob: vi.fn(),
  startTranscriptionOnlyMediaJob: vi.fn(),
  enqueueHlsEncode: vi.fn(),
  isRedisConfigured: vi.fn(),
  getMediaTranscriptByAsset: vi.fn(),
  upsertMediaTranscript: vi.fn()
}));

vi.mock('@cio/db/queries/assets', () => ({
  getAssetById: mocks.getAssetById,
  markAssetUploadComplete: mocks.markAssetUploadComplete,
  setAssetHlsStatus: mocks.setAssetHlsStatus
}));

vi.mock('@cio/core/utils/s3', () => ({
  headVideoObject: mocks.headVideoObject,
  deleteVideoObject: mocks.deleteVideoObject
}));

vi.mock('@cio/core/services/jobs/media-jobs', () => ({
  startMediaJob: mocks.startMediaJob,
  startTranscriptionOnlyMediaJob: mocks.startTranscriptionOnlyMediaJob
}));

vi.mock('@cio/db/queries', () => ({
  getMediaTranscriptByAsset: mocks.getMediaTranscriptByAsset,
  upsertMediaTranscript: mocks.upsertMediaTranscript
}));

vi.mock('@cio/jobs', () => ({
  enqueueHlsEncode: mocks.enqueueHlsEncode,
  isRedisConfigured: mocks.isRedisConfigured
}));

vi.mock('@api/constants/upload', () => ({
  MAX_FILE_SIZE: 800 * 1024 * 1024
}));

import { resolveLessonVideos } from '@api/services/v1/lessons/videos';

const ORG_ID = '3f2504e0-4f89-11d3-9a0c-0305e82c3301';
const ACTOR_ID = 'b2f0a5d4-8c1e-4a6b-9d3f-2e7c8a1b4d5e';
const ASSET_ID = '9c858901-8a57-4791-81fe-4c455b099bc9';
const SOURCE_KEY = `${ASSET_ID}/source.mp4`;

const uploadVideo = [{ type: 'upload' as const, assetId: ASSET_ID }];

function headOnlyMp4(byteSize: number) {
  mocks.headVideoObject.mockImplementation(async (key: string) =>
    key === SOURCE_KEY ? { exists: true, byteSize } : { exists: false, byteSize: 0 }
  );
}

describe('resolveLessonVideos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAssetById.mockResolvedValue({ id: ASSET_ID, kind: 'video', provider: 'upload', storageKey: null });
    mocks.markAssetUploadComplete.mockResolvedValue({ id: ASSET_ID, storageKey: SOURCE_KEY });
    mocks.isRedisConfigured.mockReturnValue(true);
    mocks.setAssetHlsStatus.mockResolvedValue(undefined);
    mocks.deleteVideoObject.mockResolvedValue(undefined);
    mocks.startMediaJob.mockResolvedValue(undefined);
    mocks.enqueueHlsEncode.mockResolvedValue(undefined);
    mocks.startTranscriptionOnlyMediaJob.mockResolvedValue(undefined);
    mocks.getMediaTranscriptByAsset.mockResolvedValue(null);
    mocks.upsertMediaTranscript.mockResolvedValue(undefined);
    headOnlyMp4(10 * 1024 * 1024);
  });

  it('passes an external video straight through without touching storage', async () => {
    const resolved = await resolveLessonVideos(ORG_ID, ACTOR_ID, [
      { type: 'youtube', link: 'https://youtube.com/watch?v=abc' }
    ]);

    expect(resolved).toEqual([{ type: 'youtube', link: 'https://youtube.com/watch?v=abc' }]);
    expect(mocks.headVideoObject).not.toHaveBeenCalled();
  });

  it('completes an upload and queues both the media pipeline and the encode', async () => {
    const resolved = await resolveLessonVideos(ORG_ID, ACTOR_ID, uploadVideo);

    expect(resolved).toEqual([{ type: 'upload', link: '', key: SOURCE_KEY, assetId: ASSET_ID }]);
    expect(mocks.markAssetUploadComplete).toHaveBeenCalledWith(ASSET_ID, ORG_ID, SOURCE_KEY);
    expect(mocks.startMediaJob).toHaveBeenCalledOnce();
    expect(mocks.enqueueHlsEncode).toHaveBeenCalledOnce();
  });

  it('rejects an object whose real size exceeds the limit, and deletes it', async () => {
    headOnlyMp4(900 * 1024 * 1024);

    await expect(resolveLessonVideos(ORG_ID, ACTOR_ID, uploadVideo)).rejects.toMatchObject({ statusCode: 413 });
    expect(mocks.deleteVideoObject).toHaveBeenCalledWith(SOURCE_KEY);
    expect(mocks.markAssetUploadComplete).not.toHaveBeenCalled();
    expect(mocks.enqueueHlsEncode).not.toHaveBeenCalled();
  });

  it('reuses the winner rather than failing when a concurrent attach completed first', async () => {
    mocks.markAssetUploadComplete.mockResolvedValue(null);
    mocks.getAssetById
      .mockResolvedValueOnce({ id: ASSET_ID, kind: 'video', provider: 'upload', storageKey: null })
      .mockResolvedValueOnce({ id: ASSET_ID, kind: 'video', provider: 'upload', storageKey: SOURCE_KEY });

    const resolved = await resolveLessonVideos(ORG_ID, ACTOR_ID, uploadVideo);

    expect(resolved).toEqual([{ type: 'upload', link: '', key: SOURCE_KEY, assetId: ASSET_ID }]);
    expect(mocks.enqueueHlsEncode).not.toHaveBeenCalled();
  });

  it('conflicts when the completion is lost and no key turns up', async () => {
    mocks.markAssetUploadComplete.mockResolvedValue(null);

    await expect(resolveLessonVideos(ORG_ID, ACTOR_ID, uploadVideo)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('reuses an asset an earlier attach already completed', async () => {
    mocks.getAssetById.mockResolvedValue({
      id: ASSET_ID,
      kind: 'video',
      provider: 'upload',
      storageKey: SOURCE_KEY
    });

    const resolved = await resolveLessonVideos(ORG_ID, ACTOR_ID, uploadVideo);

    expect(resolved).toEqual([{ type: 'upload', link: '', key: SOURCE_KEY, assetId: ASSET_ID }]);
    expect(mocks.headVideoObject).not.toHaveBeenCalled();
    expect(mocks.enqueueHlsEncode).not.toHaveBeenCalled();
  });

  it('tells the caller to upload the bytes when no object exists', async () => {
    mocks.headVideoObject.mockResolvedValue({ exists: false, byteSize: 0 });

    await expect(resolveLessonVideos(ORG_ID, ACTOR_ID, uploadVideo)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('ignores a zero-byte object rather than treating the upload as landed', async () => {
    headOnlyMp4(0);

    await expect(resolveLessonVideos(ORG_ID, ACTOR_ID, uploadVideo)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('refuses an asset from another organization', async () => {
    mocks.getAssetById.mockResolvedValue(null);

    await expect(resolveLessonVideos(ORG_ID, ACTOR_ID, uploadVideo)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('refuses an asset that is not an uploaded video', async () => {
    mocks.getAssetById.mockResolvedValue({ id: ASSET_ID, kind: 'image', provider: 'upload', storageKey: null });

    await expect(resolveLessonVideos(ORG_ID, ACTOR_ID, uploadVideo)).rejects.toMatchObject({ statusCode: 400 });
  });

  it('marks the encode failed when queueing it throws, without failing the attach', async () => {
    mocks.enqueueHlsEncode.mockRejectedValue(new Error('redis down'));

    const resolved = await resolveLessonVideos(ORG_ID, ACTOR_ID, uploadVideo);

    expect(resolved[0].key).toBe(SOURCE_KEY);
    expect(mocks.setAssetHlsStatus).toHaveBeenCalledWith(ASSET_ID, ORG_ID, 'failed');
  });

  it('skips queueing entirely when Redis is not configured', async () => {
    mocks.isRedisConfigured.mockReturnValue(false);

    const resolved = await resolveLessonVideos(ORG_ID, ACTOR_ID, uploadVideo);

    expect(resolved[0].key).toBe(SOURCE_KEY);
    expect(mocks.startMediaJob).not.toHaveBeenCalled();
    expect(mocks.enqueueHlsEncode).not.toHaveBeenCalled();
  });

  describe('with a supplied transcript', () => {
    const SCRIPT = 'Xin chào các bạn. Hãy nhắn tin qua Zalo.';
    const completedAsset = { id: ASSET_ID, kind: 'video', provider: 'upload', storageKey: SOURCE_KEY };

    function withTranscript(transcript: { script?: string; vtt?: string; language?: string }) {
      return [{ type: 'upload' as const, assetId: ASSET_ID, transcript }];
    }

    it('stores an unaligned script before queueing the pipeline that will time it', async () => {
      await resolveLessonVideos(ORG_ID, ACTOR_ID, withTranscript({ script: SCRIPT }));

      expect(mocks.upsertMediaTranscript).toHaveBeenCalledWith(
        expect.objectContaining({
          organizationId: ORG_ID,
          assetId: ASSET_ID,
          provider: 'script',
          model: 'unaligned',
          text: SCRIPT,
          segments: [],
          language: 'vi'
        })
      );
      expect(mocks.upsertMediaTranscript.mock.invocationCallOrder[0]).toBeLessThan(
        mocks.startMediaJob.mock.invocationCallOrder[0]
      );
      expect(mocks.startTranscriptionOnlyMediaJob).not.toHaveBeenCalled();
    });

    it('queues alignment when the script arrives for an already-processed upload', async () => {
      mocks.getAssetById.mockResolvedValue(completedAsset);

      await resolveLessonVideos(ORG_ID, ACTOR_ID, withTranscript({ script: SCRIPT }));

      expect(mocks.upsertMediaTranscript).toHaveBeenCalledOnce();
      expect(mocks.startTranscriptionOnlyMediaJob).toHaveBeenCalledWith({
        organizationId: ORG_ID,
        assetId: ASSET_ID,
        triggeredByProfileId: ACTOR_ID
      });
    });

    it('does not re-time a script that is already aligned', async () => {
      mocks.getAssetById.mockResolvedValue(completedAsset);
      mocks.getMediaTranscriptByAsset.mockResolvedValue({ provider: 'script', model: 'whisper-1', text: SCRIPT });

      await resolveLessonVideos(ORG_ID, ACTOR_ID, withTranscript({ script: SCRIPT }));

      expect(mocks.upsertMediaTranscript).not.toHaveBeenCalled();
      expect(mocks.startTranscriptionOnlyMediaJob).not.toHaveBeenCalled();
    });

    it('replaces a recognised transcript with a newly supplied script', async () => {
      mocks.getAssetById.mockResolvedValue(completedAsset);
      mocks.getMediaTranscriptByAsset.mockResolvedValue({ provider: 'openai', model: 'whisper-1', text: SCRIPT });

      await resolveLessonVideos(ORG_ID, ACTOR_ID, withTranscript({ script: SCRIPT }));

      expect(mocks.upsertMediaTranscript).toHaveBeenCalledOnce();
      expect(mocks.startTranscriptionOnlyMediaJob).toHaveBeenCalledOnce();
    });

    it('keeps the attach working when alignment cannot be queued', async () => {
      mocks.getAssetById.mockResolvedValue(completedAsset);
      mocks.startTranscriptionOnlyMediaJob.mockRejectedValue(new Error('Transcription not configured'));

      const resolved = await resolveLessonVideos(ORG_ID, ACTOR_ID, withTranscript({ script: SCRIPT }));

      expect(resolved[0].key).toBe(SOURCE_KEY);
    });

    it('stores a VTT cue for cue without queueing transcription', async () => {
      mocks.getAssetById.mockResolvedValue(completedAsset);
      const vtt = 'WEBVTT\n\n00:00:00.000 --> 00:00:02.500\nXin chào.\n\n00:00:02.500 --> 00:00:05.000\nZalo OA.\n';

      await resolveLessonVideos(ORG_ID, ACTOR_ID, withTranscript({ vtt, language: 'en' }));

      expect(mocks.upsertMediaTranscript).toHaveBeenCalledWith(
        expect.objectContaining({
          provider: 'script',
          model: 'vtt',
          language: 'en',
          text: 'Xin chào. Zalo OA.',
          segments: [
            { start: 0, end: 2.5, text: 'Xin chào.' },
            { start: 2.5, end: 5, text: 'Zalo OA.' }
          ]
        })
      );
      expect(mocks.startTranscriptionOnlyMediaJob).not.toHaveBeenCalled();
    });

    it('rejects a VTT with no timed cues before touching the asset', async () => {
      await expect(resolveLessonVideos(ORG_ID, ACTOR_ID, withTranscript({ vtt: 'WEBVTT\n\n' }))).rejects.toMatchObject({
        statusCode: 400
      });
      expect(mocks.getAssetById).not.toHaveBeenCalled();
      expect(mocks.upsertMediaTranscript).not.toHaveBeenCalled();
    });

    it('does not store a transcript for an asset from another organization', async () => {
      mocks.getAssetById.mockResolvedValue(null);

      await expect(resolveLessonVideos(ORG_ID, ACTOR_ID, withTranscript({ script: SCRIPT }))).rejects.toMatchObject({
        statusCode: 404
      });
      expect(mocks.upsertMediaTranscript).not.toHaveBeenCalled();
    });
  });
});
