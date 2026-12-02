import { describe, expect, it } from 'vitest';
import { applyDefaultWatchEnforcement } from './lesson-video-defaults';

const upload = (assetId: string, watchEnforced?: boolean) => ({
  type: 'upload' as const,
  link: `https://storage.test/${assetId}.mp4`,
  assetId,
  ...(watchEnforced === undefined ? {} : { watchEnforced })
});
const youtube = { type: 'youtube' as const, link: 'https://youtu.be/abc' };

describe('applyDefaultWatchEnforcement', () => {
  it('switches a manual lesson to video watch and enforces the new upload', () => {
    expect(applyDefaultWatchEnforcement('manual', [], [upload('a1')])).toEqual({
      completionPolicy: 'video_watch',
      videos: [upload('a1', true)]
    });
  });

  it('enforces only the new upload, leaving uploads the lesson already had free to seek', () => {
    const result = applyDefaultWatchEnforcement('manual', [upload('old')], [upload('a1')]);

    expect(result.videos).toEqual([upload('a1', true)]);
  });

  it('leaves the lesson alone when no added video is an upload', () => {
    expect(applyDefaultWatchEnforcement('manual', [], [youtube])).toEqual({
      completionPolicy: 'manual',
      videos: [youtube]
    });
  });

  it('keeps a policy the author chose other than manual', () => {
    expect(applyDefaultWatchEnforcement('none', [], [upload('a1')]).completionPolicy).toBe('none');
    expect(applyDefaultWatchEnforcement('practice_pass', [], [upload('a1')]).videos).toEqual([upload('a1')]);
  });

  it('adds the new upload to the enforced set of a video-watch lesson that flags its videos', () => {
    const result = applyDefaultWatchEnforcement('video_watch', [upload('old', true)], [upload('a1'), youtube]);

    expect(result.videos).toEqual([upload('a1', true), youtube]);
  });

  it('does not flag into a video-watch lesson that enforces every upload implicitly', () => {
    expect(applyDefaultWatchEnforcement('video_watch', [upload('old')], [upload('a1')]).videos).toEqual([upload('a1')]);
  });
});
