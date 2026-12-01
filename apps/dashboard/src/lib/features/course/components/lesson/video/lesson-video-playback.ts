import { classroomio, isAuthError } from '$lib/utils/services/api';
import type { LessonVideo } from './video-card-utils';

export function isHlsLessonVideo(video: LessonVideo): boolean {
  return Boolean((video.metadata as { hls?: boolean } | undefined)?.hls);
}

/**
 * Turns the relative `/hls/{assetId}/{rest}` link stored in `lesson.videos[].link` into a URL on the API base every
 * other call uses; absolute URLs pass through.
 */
export function resolveHlsUrl(rawUrl: string): string {
  if (/^https?:\/\//i.test(rawUrl)) return rawUrl;
  const match = rawUrl.match(/^\/?hls\/([^/]+)\/(.+)$/);
  if (!match) return rawUrl;

  const [, assetId, rest] = match;
  const built = classroomio.hls[':assetId']['*'].$url({ param: { assetId } });
  return built.toString().replace(/\/\*$/, '') + '/' + rest;
}

/**
 * Mints the signed HLS cookie for `assetId`. Resolves `{ authExpired: true }` when the session expired; other failures
 * resolve silently so playback can still try the session-auth streaming route.
 */
export async function mintHlsCookie(assetId: string): Promise<{ authExpired?: boolean } | void> {
  try {
    await classroomio.organization.assets[':assetId'].hls.cookie.$post({
      param: { assetId }
    });
  } catch (error) {
    if (isAuthError(error)) return { authExpired: true };
  }
}
