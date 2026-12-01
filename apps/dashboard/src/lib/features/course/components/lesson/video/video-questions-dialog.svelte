<script lang="ts">
  import type Plyr from 'plyr';
  import { onMount } from 'svelte';
  import * as Dialog from '@cio/ui/base/dialog';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { MediaPlayer } from '@cio/ui/custom/media-player';
  import { LESSON_VIDEO_QUESTION_MAX_PER_VIDEO } from '@cio/utils/validation/lesson';
  import PlusIcon from '@lucide/svelte/icons/plus';
  import { lessonVideoQuestionApi } from '$features/course/api';
  import { presignApi } from '$features/course/api/presign.svelte';
  import type { VideoQuestionDraft } from '$features/course/utils/types';
  import { snackbar } from '$features/ui/snackbar/store';
  import { t } from '$lib/utils/functions/translations';
  import { getVideoDurationSeconds, type LessonVideo } from './video-card-utils';
  import { isHlsLessonVideo, mintHlsCookie, resolveHlsUrl } from './lesson-video-playback';
  import {
    createVideoQuestionDraft,
    getVideoQuestionDraftErrors,
    toVideoQuestionDrafts,
    toVideoQuestionInputs
  } from './video-question-utils';
  import VideoQuestionEditor from './video-question-editor.svelte';

  interface Props {
    video: LessonVideo;
    assetId: string;
    courseId: string;
    lessonId: string;
    onClose: () => void;
  }

  let { video, assetId, courseId, lessonId, onClose }: Props = $props();

  const isHls = $derived(isHlsLessonVideo(video));
  const durationSeconds = $derived(getVideoDurationSeconds(video));

  let open = $state(true);
  let isLoading = $state(true);
  let isSaving = $state(false);
  let showErrors = $state(false);
  let drafts = $state<VideoQuestionDraft[]>([]);
  let playbackUrl = $state<string | null>(null);
  let currentTimeSeconds = $state(0);
  let player: Plyr | null = null;

  const draftErrors = $derived(getVideoQuestionDraftErrors(drafts, durationSeconds));
  const canAddQuestion = $derived(drafts.length < LESSON_VIDEO_QUESTION_MAX_PER_VIDEO);

  onMount(() => {
    playbackUrl = isHls ? resolveHlsUrl(video.link) : video.link;
    void loadQuestions();
    void refreshPlaybackUrl();
  });

  async function loadQuestions() {
    await lessonVideoQuestionApi.loadManaged(courseId, lessonId, true);
    const assetQuestions = lessonVideoQuestionApi.managedQuestions.filter((question) => question.assetId === assetId);
    drafts = toVideoQuestionDrafts(assetQuestions);
    isLoading = false;
  }

  async function refreshPlaybackUrl() {
    if (isHls || typeof video.key !== 'string' || video.key.length === 0) return;

    const urls = await presignApi.getVideoDownloadUrls([video.key]);
    const freshUrl = urls[video.key];
    if (freshUrl) playbackUrl = freshUrl;
  }

  function sortDrafts() {
    drafts = [...drafts].sort((left, right) => left.atSeconds - right.atSeconds);
  }

  function addQuestion() {
    drafts = [...drafts, createVideoQuestionDraft(Math.floor(currentTimeSeconds))];
    sortDrafts();
  }

  function updateDraft(next: VideoQuestionDraft) {
    drafts = drafts.map((draft) => (draft.key === next.key ? next : draft));
  }

  function removeDraft(draftKey: string) {
    drafts = drafts.filter((draft) => draft.key !== draftKey);
  }

  function seekTo(seconds: number) {
    if (!player) return;

    player.currentTime = seconds;
  }

  function close() {
    open = false;
    onClose();
  }

  async function save() {
    showErrors = true;
    if (draftErrors.size > 0) {
      snackbar.error('course.navItem.lessons.video_questions.errors.fix_before_save');
      return;
    }

    isSaving = true;
    const saved = await lessonVideoQuestionApi.saveForAsset(courseId, lessonId, assetId, toVideoQuestionInputs(drafts));
    isSaving = false;
    if (!saved) return;

    snackbar.success('course.navItem.lessons.video_questions.saved');
    close();
  }
</script>

<Dialog.Root
  bind:open
  onOpenChange={(isOpen) => {
    if (!isOpen) onClose();
  }}
>
  <Dialog.Content class="max-h-[90vh] w-[95%] max-w-4xl! grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden pb-0">
    <Dialog.Header>
      <Dialog.Title>{$t('course.navItem.lessons.video_questions.dialog_title')}</Dialog.Title>
      <Dialog.Description>{$t('course.navItem.lessons.video_questions.dialog_description')}</Dialog.Description>
    </Dialog.Header>

    <div class="grid min-h-0 gap-4 overflow-y-auto p-1 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:overflow-hidden">
      <div class="space-y-2 md:overflow-y-auto">
        <div class="aspect-video overflow-hidden rounded-md border bg-black">
          {#if playbackUrl}
            <MediaPlayer
              source={{ type: 'upload', url: playbackUrl, hls: isHls }}
              options={{
                controls: true,
                playsinline: true,
                width: '100%',
                onTimeUpdate: (seconds) => {
                  currentTimeSeconds = seconds;
                },
                onPlayerReady: (readyPlayer) => {
                  player = readyPlayer;
                },
                onBeforeHlsLoad: isHls ? () => mintHlsCookie(assetId) : undefined
              }}
            />
          {/if}
        </div>
        <p class="ui:text-muted-foreground text-xs">{$t('course.navItem.lessons.video_questions.preview_hint')}</p>
      </div>

      <div class="min-h-0 space-y-3 md:overflow-y-auto md:pr-1">
        {#if isLoading}
          <Skeleton class="h-40 w-full" />
        {:else}
          {#if drafts.length === 0}
            <p class="ui:text-muted-foreground rounded-lg border border-dashed p-4 text-sm">
              {$t('course.navItem.lessons.video_questions.empty')}
            </p>
          {/if}

          {#each drafts as draft, index (draft.key)}
            <VideoQuestionEditor
              question={draft}
              {index}
              errors={showErrors ? (draftErrors.get(draft.key) ?? []) : []}
              {currentTimeSeconds}
              onChange={updateDraft}
              onTimeCommitted={sortDrafts}
              onRemove={() => removeDraft(draft.key)}
              onSeek={seekTo}
            />
          {/each}

          <Button variant="outline" size="sm" disabled={!canAddQuestion} onclick={addQuestion}>
            <PlusIcon class="size-4" />
            {$t('course.navItem.lessons.video_questions.add_question')}
          </Button>
          {#if !canAddQuestion}
            <p class="ui:text-muted-foreground text-xs">
              {$t('course.navItem.lessons.video_questions.max_reached', { max: LESSON_VIDEO_QUESTION_MAX_PER_VIDEO })}
            </p>
          {/if}
        {/if}
      </div>
    </div>

    <Dialog.Footer class="ui:border-border -mx-6 border-t px-6 py-4">
      <Button variant="outline" onclick={close} disabled={isSaving}>
        {$t('course.navItem.lessons.video_questions.cancel')}
      </Button>
      <Button onclick={save} loading={isSaving} disabled={isLoading}>
        {$t('course.navItem.lessons.video_questions.save')}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
