import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getAssetById: vi.fn(),
  getMediaTranscriptByAsset: vi.fn(),
  hasActiveMediaJobForAsset: vi.fn(),
  createMediaJob: vi.fn(),
  updateMediaJob: vi.fn(),
  enqueueTranscriptionOnly: vi.fn()
}));

vi.mock('@cio/db/queries', () => ({
  createMediaJob: mocks.createMediaJob,
  getMediaJobById: vi.fn(),
  getMediaTranscriptByAsset: mocks.getMediaTranscriptByAsset,
  hasActiveMediaJobForAsset: mocks.hasActiveMediaJobForAsset,
  listJobStepsByRun: vi.fn(),
  listLatestMediaJobsByAsset: vi.fn(),
  listMediaJobsByIds: vi.fn(),
  requestMediaJobCancel: vi.fn(),
  updateMediaJob: mocks.updateMediaJob
}));
vi.mock('@cio/db/queries/assets', () => ({ getAssetById: mocks.getAssetById }));
vi.mock('@cio/jobs', () => ({
  enqueueGenerateThumbnailOnly: vi.fn(),
  enqueueLessonVideoPipeline: vi.fn(),
  enqueueTranscriptionOnly: mocks.enqueueTranscriptionOnly,
  isRedisConfigured: () => true
}));
vi.mock('@cio/core/utils/redis/redis', () => ({ logRedisUnavailableOnce: vi.fn() }));
vi.mock('@cio/core/services/jobs/media-jobs', () => ({ startYoutubeCaptionsJob: vi.fn() }));

import { startAssetTranscriptJob } from '@api/services/jobs/media-jobs';

const ORG_ID = '3f2504e0-4f89-11d3-9a0c-0305e82c3301';
const ASSET_ID = '9c858901-8a57-4791-81fe-4c455b099bc9';
const input = { organizationId: ORG_ID, assetId: ASSET_ID, triggeredByProfileId: null };

describe('startAssetTranscriptJob on an upload', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.OPENAI_API_KEY = 'sk-test';
    mocks.getAssetById.mockResolvedValue({
      id: ASSET_ID,
      organizationId: ORG_ID,
      kind: 'video',
      provider: 'upload',
      storageKey: `${ASSET_ID}/source.mp4`,
      hlsAudioKey: null
    });
    mocks.hasActiveMediaJobForAsset.mockResolvedValue(false);
    mocks.createMediaJob.mockResolvedValue({ id: 'job-1' });
    mocks.updateMediaJob.mockResolvedValue({ id: 'job-1' });
    mocks.enqueueTranscriptionOnly.mockResolvedValue({ rootJobId: 'root', jobIds: {} });
  });

  it.each([
    ['an aligned script', 'whisper-1'],
    ['a supplied VTT', 'vtt']
  ])('refuses to replace %s', async (_label, model) => {
    mocks.getMediaTranscriptByAsset.mockResolvedValue({ provider: 'script', model });

    await expect(startAssetTranscriptJob(input)).rejects.toMatchObject({ statusCode: 409 });
    expect(mocks.createMediaJob).not.toHaveBeenCalled();
  });

  it('transcribes a script still waiting to be timed', async () => {
    mocks.getMediaTranscriptByAsset.mockResolvedValue({ provider: 'script', model: 'unaligned' });

    await startAssetTranscriptJob(input);

    expect(mocks.enqueueTranscriptionOnly).toHaveBeenCalledOnce();
  });

  it('re-transcribes a recognised transcript', async () => {
    mocks.getMediaTranscriptByAsset.mockResolvedValue({ provider: 'openai', model: 'whisper-1' });

    await startAssetTranscriptJob(input);

    expect(mocks.enqueueTranscriptionOnly).toHaveBeenCalledOnce();
  });
});
