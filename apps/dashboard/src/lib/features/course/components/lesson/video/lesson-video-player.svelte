<script lang="ts">
  import type Plyr from 'plyr';
  import { onDestroy, onMount } from 'svelte';
  import { MediaPlayer } from '@cio/ui/custom/media-player';
  import { presignApi } from '$features/course/api/presign.svelte';
  import { mediaApi } from '$features/media/api';
  import { jobsApi, JobPoller, type MediaJobEnvelope } from '$features/jobs';
  import { t } from '$lib/utils/functions/translations';
  import { sidePanel } from '$features/side-panel';
  import { classroomio } from '$lib/utils/services/api';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { lessonApi, lessonVideoQuestionApi } from '$features/course/api';
  import { snackbar } from '$features/ui/snackbar/store';
  import type { AssetTranscriptPayload } from '$features/media/utils/types';
  import { isCourseLearnerView } from '$lib/utils/store/app';
  import { resolveWatchEnforcedAssetIds, type LessonVideo } from './video-card-utils';
  import { lessonVideoBus } from './lesson-video-bus.svelte';
  import { TRANSCRIPT_PANEL_ID } from './transcript-panel-definition';
  import TranscriptSidePanel from './transcript-side-panel.svelte';
  import VideoQuestionOverlay from './video-question-overlay.svelte';
  import { isHlsLessonVideo, mintHlsCookie, resolveHlsUrl } from './lesson-video-playback';
  import { findDueVideoQuestion, getPreviousCheckpointSeconds } from './video-question-utils';

  /**
   * Fetch the transcript VTT through the typed RPC client and turn it
   * into a `blob:` URL. We can't point the `<track>` element directly at
   * the api URL: `<video crossorigin>` would force CORS on every video
   * subresource (poster on r2.dev, Plyr's `blank.mp4`, …) and break
   * those. Without `crossorigin` the browser refuses cross-origin
   * tracks. `blob:` URLs side-step both: same-origin from the browser's
   * POV, and the fetch itself runs through the same auth'd path as
   * every other API call.
   */
  let blobTrackUrl = $state<string | null>(null);
  let revokeBlobTrackUrl: (() => void) | null = null;

  async function loadTranscriptTrack(rawUrl: string): Promise<void> {
    const match = rawUrl.match(/^\/?transcripts\/([^/]+)\/track\.vtt$/);
    if (!match) {
      blobTrackUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : null;
      return;
    }

    const [, assetId] = match;
    try {
      const response = await classroomio.transcripts[':assetId']['track.vtt'].$get({ param: { assetId } });
      if (!response.ok) return;

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      revokeBlobTrackUrl?.();
      revokeBlobTrackUrl = () => URL.revokeObjectURL(url);
      blobTrackUrl = url;
    } catch (error) {
      console.warn('Failed to load transcript track', error);
    }
  }

  interface Props {
    video: LessonVideo;
    courseId: string;
    lessonId: string;
    videoIndex: number;
  }

  let { video, courseId, lessonId, videoIndex }: Props = $props();

  let localTranscript = $state<AssetTranscriptPayload | null>(null);
  let localTranscriptLoading = $state(false);

  // The parent keys this component on the upload assetId / link, so each
  // mount maps to a single asset; lifecycle is plain onMount/onDestroy.
  const uploadAssetId =
    video.type === 'upload' ? ((video as LessonVideo & { assetId?: string }).assetId ?? null) : null;
  const uploadStorageKey =
    video.type === 'upload' && typeof video.key === 'string' && video.key.length > 0 ? video.key : null;

  // YouTube assets also register on the transcript bus so the side panel
  // can display their captions once fetched.
  const youtubeAssetId =
    video.type === 'youtube' ? ((video as LessonVideo & { assetId?: string }).assetId ?? null) : null;

  /** The assetId used for transcript loading — upload or YouTube. */
  const transcriptAssetId = uploadAssetId ?? youtubeAssetId;

  /** Refresh ~10 minutes before server presign expiry (1 hour). */
  const PLAYBACK_URL_REFRESH_MS = 50 * 60 * 1000;

  let isMounted = true;
  const isHls = $derived(isHlsLessonVideo(video));
  let playbackUrl = $state(isHlsLessonVideo(video) ? resolveHlsUrl(video.link) : video.link);
  let playbackUrlIssuedAt = $state(Date.now());
  let playbackRefreshTimer: ReturnType<typeof setTimeout> | null = null;
  let vttRefetchTimer: ReturnType<typeof setTimeout> | null = null;
  let jobPoller: JobPoller<MediaJobEnvelope> | null = null;

  let localSeekFn: (seconds: number) => void = () => {};

  function ownsPlaybackBus(): boolean {
    return uploadAssetId !== null && lessonVideoBus.assetId === uploadAssetId;
  }

  function syncPlaybackBus(): void {
    if (!uploadAssetId) return;

    lessonVideoBus.assetId = uploadAssetId;
    lessonVideoBus.setSeekFn(localSeekFn);
  }

  function syncTranscriptToRegistry(): void {
    if (!transcriptAssetId) return;

    lessonVideoBus.updateTranscriptSource(transcriptAssetId, {
      transcript: localTranscript,
      transcriptLoading: localTranscriptLoading
    });
  }

  $effect(() => {
    const rawUrl = localTranscript?.vttUrl;
    if (!rawUrl) {
      revokeBlobTrackUrl?.();
      revokeBlobTrackUrl = null;
      blobTrackUrl = null;
      return;
    }
    void loadTranscriptTrack(rawUrl);
  });

  $effect(() => {
    playbackUrl = isHlsLessonVideo(video) ? resolveHlsUrl(video.link) : video.link;
    playbackUrlIssuedAt = Date.now();
    schedulePlaybackUrlRefresh();
  });

  function clearPlaybackRefreshTimer() {
    if (playbackRefreshTimer) {
      clearTimeout(playbackRefreshTimer);
      playbackRefreshTimer = null;
    }
  }

  function schedulePlaybackUrlRefresh() {
    clearPlaybackRefreshTimer();
    if (!uploadStorageKey || isHls) return;

    const delayMs = PLAYBACK_URL_REFRESH_MS - (Date.now() - playbackUrlIssuedAt);
    if (delayMs <= 0) {
      void refreshPlaybackUrlIfIdle();
      return;
    }

    playbackRefreshTimer = setTimeout(() => {
      void refreshPlaybackUrlIfIdle();
    }, delayMs);
  }

  async function refreshPlaybackUrl(): Promise<string | null> {
    if (!uploadStorageKey || !isMounted) return null;

    const urls = await presignApi.getVideoDownloadUrls([uploadStorageKey]);
    const freshUrl = urls[uploadStorageKey];

    if (!freshUrl || !isMounted) return null;

    playbackUrl = freshUrl;
    playbackUrlIssuedAt = Date.now();
    schedulePlaybackUrlRefresh();

    return freshUrl;
  }

  async function refreshPlaybackUrlIfIdle(): Promise<string | null> {
    if (lessonVideoBus.hasPlayed) return null;

    return refreshPlaybackUrl();
  }

  async function handlePlaybackReload(): Promise<boolean> {
    pendingResumeSeconds = lessonVideoBus.currentTimeSeconds;

    if (uploadStorageKey) {
      return Boolean(await refreshPlaybackUrl());
    }

    return true;
  }

  let pendingResumeSeconds: number | null = null;

  function handleSourceLoaded(element: HTMLVideoElement) {
    if (pendingResumeSeconds == null || pendingResumeSeconds <= 0) return;

    element.currentTime = pendingResumeSeconds;
    pendingResumeSeconds = null;
  }

  function clearVttRefetchTimer() {
    if (vttRefetchTimer) {
      clearTimeout(vttRefetchTimer);
      vttRefetchTimer = null;
    }
  }

  function scheduleVttRefetch(expiresAtIso: string | undefined) {
    clearVttRefetchTimer();
    if (!expiresAtIso) return;

    const deadlineMs = new Date(expiresAtIso).getTime() - 60_000;
    const delayMs = deadlineMs - Date.now();

    if (delayMs <= 0) {
      void loadTranscript();

      return;
    }

    vttRefetchTimer = setTimeout(() => {
      void loadTranscript();
    }, delayMs);
  }

  function stopJobPoller() {
    jobPoller?.stop();
    jobPoller = null;
  }

  async function loadTranscript(): Promise<void> {
    if (!transcriptAssetId) {
      if (isMounted) {
        localTranscript = null;
        syncTranscriptToRegistry();
      }

      return;
    }

    if (!isMounted) return;

    localTranscriptLoading = true;
    syncTranscriptToRegistry();

    try {
      const data = await mediaApi.getAssetTranscript(transcriptAssetId);

      if (!isMounted) return;

      localTranscript = data;
      scheduleVttRefetch(data?.vttUrlExpiresAt);
      syncTranscriptToRegistry();
    } finally {
      if (isMounted) {
        localTranscriptLoading = false;
        syncTranscriptToRegistry();
      }
    }
  }

  async function watchJobsUntilTerminalThenReload(): Promise<void> {
    if (!transcriptAssetId || localTranscript || !isMounted) return;

    stopJobPoller();

    const runs = await jobsApi.getMediaJobsForAsset(transcriptAssetId);

    if (!isMounted) return;

    const latest = runs?.[0];

    if (!latest) return;

    if (latest.job.status === 'completed') {
      void loadTranscript();

      return;
    }

    if (latest.job.status === 'failed' || latest.job.status === 'canceled') {
      return;
    }

    jobPoller = new JobPoller<MediaJobEnvelope>({
      fetch: () => jobsApi.getMediaJob(latest.job.id),
      onUpdate: (envelope) => {
        if (envelope.job.status === 'completed') {
          stopJobPoller();
          void loadTranscript();
        }

        if (envelope.job.status === 'failed' || envelope.job.status === 'canceled') {
          stopJobPoller();
        }
      }
    });
    jobPoller.start();
  }

  const isEnforceableUpload = $derived(video.type === 'upload' || isHls);

  const isWatchEnforcedForVideo = $derived.by(() => {
    const lesson = lessonApi.lesson;
    if (!lesson || !uploadAssetId || !isEnforceableUpload) return false;

    const enforcedAssetIds = resolveWatchEnforcedAssetIds(lesson.videos, lesson.completionPolicy);

    return enforcedAssetIds.includes(uploadAssetId);
  });

  const assetWatchProgress = $derived.by(() => {
    const lesson = lessonApi.lesson;
    if (!lesson?.watchProgress?.assets || !uploadAssetId) return null;

    return lesson.watchProgress.assets.find((asset) => asset.assetId === uploadAssetId) ?? null;
  });

  const seekPolicy = $derived.by(() => {
    const lesson = lessonApi.lesson;
    if (!$isCourseLearnerView || !lesson || lesson.completionPolicy !== 'video_watch' || !isWatchEnforcedForVideo) {
      return undefined;
    }

    if (assetWatchProgress?.isComplete) {
      return undefined;
    }

    return {
      mode: 'locked_until_complete' as const,
      watchThresholdPercent: lesson.videoWatchThreshold ?? 95,
      initialFurthestSeconds: assetWatchProgress?.furthestSeconds ?? 0,
      onProgress: (payload: { positionSeconds: number; playedDeltaSeconds: number; durationSeconds: number }) => {
        if (!uploadAssetId) return;

        void lessonApi.reportWatchProgress(courseId, lessonId, {
          ...payload,
          assetId: uploadAssetId
        });
      },
      onSeekBlocked: () => {
        snackbar.error('course.navItem.lessons.watch_progress.seek_blocked');
      }
    };
  });

  async function restoreWatchProgress(): Promise<void> {
    if (!$isCourseLearnerView || !uploadAssetId) return;

    const cachedAsset = assetWatchProgress;
    if (cachedAsset?.lastPositionSeconds && cachedAsset.lastPositionSeconds > 0) {
      pendingResumeSeconds = cachedAsset.lastPositionSeconds;
      return;
    }

    const progress = await lessonApi.getWatchProgress(courseId, lessonId);
    const assetProgress = progress?.assets?.find((asset) => asset.assetId === uploadAssetId);
    if (assetProgress?.lastPositionSeconds && assetProgress.lastPositionSeconds > 0) {
      pendingResumeSeconds = assetProgress.lastPositionSeconds;
    }
  }

  const isQuestionGateEnabled = $derived($isCourseLearnerView && uploadAssetId !== null);

  const assetQuestions = $derived(
    isQuestionGateEnabled && lessonVideoQuestionApi.learnerLessonId === lessonId
      ? lessonVideoQuestionApi.learnerQuestions.filter((question) => question.assetId === uploadAssetId)
      : []
  );

  let activeQuestionId = $state<string | null>(null);
  const activeQuestion = $derived(assetQuestions.find((question) => question.id === activeQuestionId) ?? null);
  let gatePlayer: Plyr | null = null;

  function holdAtDueQuestion(seconds: number) {
    if (activeQuestionId || !gatePlayer) return;

    const dueQuestion = findDueVideoQuestion(assetQuestions, seconds);
    if (!dueQuestion) return;

    activeQuestionId = dueQuestion.id;
    gatePlayer.pause();
    gatePlayer.currentTime = dueQuestion.atSeconds;
  }

  function keepPausedWhileAsking() {
    if (!activeQuestion || !gatePlayer) return;

    gatePlayer.pause();
    gatePlayer.currentTime = activeQuestion.atSeconds;
  }

  function resumePlayback(fromSeconds?: number) {
    activeQuestionId = null;
    if (!gatePlayer) return;

    if (fromSeconds !== undefined) gatePlayer.currentTime = fromSeconds;
    // Browsers reject play() when a later pause interrupts it; that is not a playback failure.
    void Promise.resolve(gatePlayer.play()).catch(() => undefined);
  }

  function rewatchBeforeActiveQuestion() {
    if (!activeQuestion) return;

    resumePlayback(getPreviousCheckpointSeconds(assetQuestions, activeQuestion.atSeconds));
  }

  function answerActiveQuestion(optionIds: string[]) {
    if (!activeQuestion) return Promise.resolve(null);

    return lessonVideoQuestionApi.answer(courseId, lessonId, activeQuestion.id, optionIds);
  }

  onMount(() => {
    // Register on the transcript bus for both upload and YouTube assets
    if (transcriptAssetId) {
      lessonVideoBus.registerTranscriptSource({
        assetId: transcriptAssetId,
        videoIndex,
        transcript: null,
        transcriptLoading: false,
        currentTimeSeconds: 0,
        seek: video.type === 'youtube' ? () => {} : (seconds) => localSeekFn(seconds)
      });
    }

    if (uploadAssetId && (lessonVideoBus.assetId === null || lessonVideoBus.assetId === uploadAssetId)) {
      syncPlaybackBus();
    }

    void restoreWatchProgress();

    if (isQuestionGateEnabled) {
      void lessonVideoQuestionApi.loadLearner(courseId, lessonId);
    }

    void (async () => {
      await loadTranscript();
      if (!isMounted) return;

      await watchJobsUntilTerminalThenReload();
    })();
  });

  onDestroy(() => {
    isMounted = false;
    clearPlaybackRefreshTimer();
    clearVttRefetchTimer();
    stopJobPoller();
    revokeBlobTrackUrl?.();
    revokeBlobTrackUrl = null;

    if (transcriptAssetId) {
      lessonVideoBus.unregisterTranscriptSource(transcriptAssetId);
    }

    if (lessonVideoBus.transcriptSources.size === 0) {
      lessonVideoBus.reset();
      sidePanel.closeIfScope('lesson');
      return;
    }

    if (uploadAssetId && ownsPlaybackBus()) {
      lessonVideoBus.assetId = null;
      lessonVideoBus.currentTimeSeconds = 0;
      lessonVideoBus.hasPlayed = false;
      lessonVideoBus.setSeekFn(() => {});
    }
  });

  const tracks = $derived(
    blobTrackUrl && localTranscript
      ? [
          {
            kind: 'captions' as const,
            src: blobTrackUrl,
            srclang: localTranscript.language,
            label: t.get('course.navItem.lessons.materials.tabs.video.transcript.captions_label'),
            default: false
          }
        ]
      : []
  );

  function handleFirstPlay() {
    syncPlaybackBus();
    lessonVideoBus.hasPlayed = true;
  }

  const FULLSCREEN_STAGE_SELECTOR = '[data-lesson-video-stage]';

  let isFullscreen = $state(false);
  let isFullscreenTranscriptOpen = $state(false);

  function openTranscriptPanel() {
    if (!transcriptAssetId) return;

    lessonVideoBus.selectTranscriptSource(transcriptAssetId);

    if (isFullscreen) {
      isFullscreenTranscriptOpen = !isFullscreenTranscriptOpen;
      return;
    }

    sidePanel.open(TRANSCRIPT_PANEL_ID);
  }

  function handleFullscreenChange(nextIsFullscreen: boolean) {
    isFullscreen = nextIsFullscreen;

    if (nextIsFullscreen) {
      isFullscreenTranscriptOpen = Boolean(transcriptAssetId) && sidePanel.activePanelId === TRANSCRIPT_PANEL_ID;
      return;
    }

    if (isFullscreenTranscriptOpen) {
      sidePanel.open(TRANSCRIPT_PANEL_ID);
    }
    isFullscreenTranscriptOpen = false;
  }

  function closeFullscreenTranscript() {
    isFullscreenTranscriptOpen = false;
    sidePanel.close();
  }

  const transcriptPanelControl = $derived(
    localTranscript
      ? {
          label: t.get('course.navItem.lessons.materials.tabs.video.transcript.open_side_panel'),
          onClick: openTranscriptPanel
        }
      : undefined
  );
</script>

<div class="lesson-video-stage w-full" data-lesson-video-stage>
  <div class="lesson-video-stage__player relative min-w-0">
    <MediaPlayer
      source={{
        type: video.type,
        url: playbackUrl,
        hls: isHls,
        metadata: video.metadata as { thumbnailUrl?: string; title?: string } | undefined,
        tracks
      }}
      options={{
        maxHeight: '569px',
        width: '100%',
        controls: true,
        playsinline: true,
        isLearnerView: $isCourseLearnerView,
        vimeoPrivacyErrorTitle: $t('course.navItem.lessons.materials.tabs.video.add_video.vimeo_privacy_error_title'),
        vimeoPrivacyErrorDescription: $t(
          'course.navItem.lessons.materials.tabs.video.add_video.vimeo_privacy_error_description'
        ),
        vimeoPrivacyErrorUnlistedHint: $t(
          'course.navItem.lessons.materials.tabs.video.add_video.vimeo_privacy_error_unlisted_hint'
        ),
        vimeoPrivacyErrorDomainPrefix: $t(
          'course.navItem.lessons.materials.tabs.video.add_video.vimeo_privacy_error_domain_prefix'
        ),
        vimeoPrivacyErrorDomainSuffix: $t(
          'course.navItem.lessons.materials.tabs.video.add_video.vimeo_privacy_error_domain_suffix'
        ),
        vimeoPrivacyErrorOtherHint: $t(
          'course.navItem.lessons.materials.tabs.video.add_video.vimeo_privacy_error_other_hint'
        ),
        vimeoRetryLabel: $t('course.navItem.lessons.materials.tabs.video.add_video.vimeo_retry_label'),
        vimeoLearnerErrorTitle: $t('course.navItem.lessons.materials.tabs.video.add_video.vimeo_learner_error_title'),
        vimeoLearnerErrorDescription: $t(
          'course.navItem.lessons.materials.tabs.video.add_video.vimeo_learner_error_description'
        ),
        onTimeUpdate: (seconds) => {
          if (uploadAssetId) {
            lessonVideoBus.updateTranscriptSource(uploadAssetId, { currentTimeSeconds: seconds });
          }

          if (ownsPlaybackBus()) {
            lessonVideoBus.currentTimeSeconds = seconds;
          }

          holdAtDueQuestion(seconds);
        },
        onPlayerReady: (player) => {
          localSeekFn = (seconds) => {
            player.currentTime = seconds;
          };

          if (ownsPlaybackBus()) {
            lessonVideoBus.setSeekFn(localSeekFn);
          }

          gatePlayer = player;
          player.on('play', keepPausedWhileAsking);
        },
        onFirstPlay: handleFirstPlay,
        onSourceLoaded: handleSourceLoaded,
        onBeforeHlsLoad: isHls && uploadAssetId ? () => mintHlsCookie(uploadAssetId) : undefined,
        transcriptPanelControl,
        loadingLabel: $t('course.navItem.lessons.materials.tabs.video.loading'),
        playbackErrorLabel: $t('course.navItem.lessons.materials.tabs.video.playback_error'),
        playbackReloadLabel: $t('course.navItem.lessons.materials.tabs.video.playback_reload'),
        onPlaybackReload: handlePlaybackReload,
        playbackAuthErrorLabel: $t('course.navItem.lessons.materials.tabs.video.playback_auth_error'),
        playbackAuthActionLabel: $t('course.navItem.lessons.materials.tabs.video.playback_auth_action'),
        onPlaybackAuthRequired: () => goto(resolve('/login', {})),
        seekPolicy,
        fullscreenContainer: FULLSCREEN_STAGE_SELECTOR,
        onFullscreenChange: handleFullscreenChange
      }}
    />

    {#if activeQuestion}
      {#key activeQuestion.id}
        <VideoQuestionOverlay
          question={activeQuestion}
          onSubmit={answerActiveQuestion}
          onContinue={() => resumePlayback()}
          onRewatch={rewatchBeforeActiveQuestion}
        />
      {/key}
    {/if}
  </div>

  {#if isFullscreen && isFullscreenTranscriptOpen}
    <aside class="lesson-video-stage__transcript ui:bg-background ui:text-foreground flex min-h-0 flex-col">
      <TranscriptSidePanel onClose={closeFullscreenTranscript} />
    </aside>
  {/if}
</div>

<style>
  .lesson-video-stage:fullscreen,
  .lesson-video-stage:global(.plyr--fullscreen-fallback) {
    display: flex;
    background: #000;
  }

  .lesson-video-stage:fullscreen .lesson-video-stage__player,
  .lesson-video-stage:global(.plyr--fullscreen-fallback) .lesson-video-stage__player {
    flex: 1 1 0%;
    height: 100%;
  }

  .lesson-video-stage:fullscreen .lesson-video-stage__player > :global(div),
  .lesson-video-stage:global(.plyr--fullscreen-fallback) .lesson-video-stage__player > :global(div) {
    height: 100%;
  }

  .lesson-video-stage__transcript {
    width: min(380px, 40vw);
    height: 100%;
  }

  @media (orientation: portrait) {
    .lesson-video-stage:fullscreen,
    .lesson-video-stage:global(.plyr--fullscreen-fallback) {
      flex-direction: column;
    }

    .lesson-video-stage__transcript {
      width: 100%;
      height: 45%;
    }
  }
</style>
