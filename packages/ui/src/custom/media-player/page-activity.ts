const YOUTUBE_IFRAME_SELECTOR = 'iframe[src*="youtube.com/embed"], iframe[src*="youtube-nocookie.com/embed"]';
const VIMEO_IFRAME_SELECTOR = 'iframe[src*="player.vimeo.com"]';
const YOUTUBE_PAUSE_COMMAND = JSON.stringify({ event: 'command', func: 'pauseVideo', args: '' });
const VIMEO_PAUSE_COMMAND = JSON.stringify({ method: 'pause' });

function isFocusInsideFrame(frame?: HTMLIFrameElement): boolean {
  const active = document.activeElement;
  if (!(active instanceof HTMLIFrameElement)) return false;

  return frame ? active === frame : true;
}

/**
 * Calls `onInactive` when the tab is hidden or the window loses focus to another tab or app.
 * Focus moving into an iframe on this page (an embedded player) does not count. Returns a cleanup.
 */
export function onPageInactive(onInactive: () => void): () => void {
  let isDisposed = false;

  const handleVisibilityChange = () => {
    if (document.hidden) onInactive();
  };

  // The window blurs before document.activeElement moves into a focused iframe.
  const handleWindowBlur = () => {
    setTimeout(() => {
      if (isDisposed || isFocusInsideFrame()) return;

      onInactive();
    }, 0);
  };

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('blur', handleWindowBlur);

  return () => {
    isDisposed = true;
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('blur', handleWindowBlur);
  };
}

function postToFrames(selector: string, message: string): void {
  document.querySelectorAll<HTMLIFrameElement>(selector).forEach((frame) => {
    frame.contentWindow?.postMessage(message, '*');
  });
}

/**
 * Pauses every playing `<video>` on the page except one in picture-in-picture, and sends a pause
 * command to embedded YouTube (needs `enablejsapi=1`) and Vimeo players.
 */
export function pausePageVideos(): void {
  document.querySelectorAll('video').forEach((video) => {
    if (video.paused || document.pictureInPictureElement === video) return;

    video.pause();
  });

  postToFrames(YOUTUBE_IFRAME_SELECTOR, YOUTUBE_PAUSE_COMMAND);
  postToFrames(VIMEO_IFRAME_SELECTOR, VIMEO_PAUSE_COMMAND);
}

/** Pauses page videos whenever the page becomes inactive. Returns a cleanup. */
export function pauseVideosWhenPageInactive(): () => void {
  return onPageInactive(pausePageVideos);
}

/**
 * Svelte action for embeds with no playback API (Google Drive, Muse): once the learner has
 * focused the frame, hiding the tab reloads it, which is the only way to stop its playback.
 */
export function reloadWhenPageHidden(frame: HTMLIFrameElement): { destroy: () => void } {
  let hasFocusedFrame = false;
  let isDisposed = false;

  const handleWindowBlur = () => {
    setTimeout(() => {
      if (isDisposed || !isFocusInsideFrame(frame)) return;

      hasFocusedFrame = true;
    }, 0);
  };

  const handleVisibilityChange = () => {
    if (!document.hidden || !hasFocusedFrame) return;

    hasFocusedFrame = false;
    const source = frame.src;
    frame.src = source;
  };

  window.addEventListener('blur', handleWindowBlur);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  return {
    destroy() {
      isDisposed = true;
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }
  };
}

/** Adds `enablejsapi=1` so the page can pause the embed via postMessage. */
export function withYoutubeJsApi(embedUrl: string): string {
  try {
    const url = new URL(embedUrl);
    url.searchParams.set('enablejsapi', '1');

    return url.toString();
  } catch {
    return embedUrl;
  }
}
