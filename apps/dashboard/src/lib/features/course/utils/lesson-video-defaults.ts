import type { Lesson } from './types';

type LessonVideo = NonNullable<Lesson['videos']>[number];

/**
 * Uploaded videos added to a lesson are watch-enforced by default, so learners cannot seek past what they watched.
 * A `manual` lesson switches to `video_watch`; `none` and `practice_pass` were chosen by the author and stay.
 * A `video_watch` lesson with no flagged video already enforces every upload, so its flags stay untouched.
 */
export function applyDefaultWatchEnforcement(
  completionPolicy: Lesson['completionPolicy'],
  existingVideos: LessonVideo[],
  addedVideos: LessonVideo[]
): { completionPolicy: Lesson['completionPolicy']; videos: LessonVideo[] } {
  const unchanged = { completionPolicy, videos: addedVideos };
  if (!addedVideos.some((video) => video.type === 'upload' && video.assetId)) return unchanged;

  const switchesToWatch = completionPolicy === 'manual';
  const extendsFlaggedSet = completionPolicy === 'video_watch' && existingVideos.some((video) => video.watchEnforced);
  if (!switchesToWatch && !extendsFlaggedSet) return unchanged;

  return {
    completionPolicy: 'video_watch',
    videos: addedVideos.map((video) =>
      video.type === 'upload' && video.assetId ? { ...video, watchEnforced: true } : video
    )
  };
}
