<script lang="ts">
  import { Button } from '@cio/ui/base/button';
  import { onDestroy } from 'svelte';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
  import PhoneOffIcon from '@lucide/svelte/icons/phone-off';
  import RotateCcwIcon from '@lucide/svelte/icons/rotate-ccw';

  import { currentOrg } from '$lib/utils/store/org';
  import { profile } from '$lib/utils/store/user';
  import { t } from '$lib/utils/functions/translations';
  import { practiceApi } from '$features/practice/api/practice.svelte';
  import {
    CallFeedbackCard,
    CallHeader,
    CallInfoCard,
    CallRecordingBar,
    CallReviewCard,
    CallTranscript,
    ScenarioBriefCard
  } from '$features/practice/components';
  import { activeTranscriptMessageId } from '$features/practice/utils/practice-utils';
  import type { PracticeCallDetail, PracticeChatMessage } from '$features/practice/utils/types';

  interface Props {
    callId: string;
    backHref: string;
    backLabel: string;
    retryHref?: (scenarioId: string) => string;
    qaReportHref?: string;
  }

  let { callId, backHref, backLabel, retryHref, qaReportHref }: Props = $props();

  let call = $state<PracticeCallDetail | null>(null);
  let notFound = $state(false);
  let isEnding = $state(false);
  let playbackTime = $state(0);
  let playbackPaused = $state(true);
  let playbackMedia = $state<HTMLAudioElement>();
  let mediaDuration = $state(0);
  let recordingExpired = $state(true);
  const scopeKey = $derived(`${$currentOrg.id}:${$profile.id}:${callId}`);
  let loadedKey = '';
  let loadVersion = 0;
  let disposed = false;

  onDestroy(() => {
    disposed = true;
  });

  $effect(() => {
    const organizationId = $currentOrg.id;
    const loadKey = scopeKey;
    if (loadKey === loadedKey) return;

    loadedKey = loadKey;
    const version = ++loadVersion;
    call = null;
    notFound = false;
    playbackTime = 0;
    playbackPaused = true;
    mediaDuration = 0;
    if (organizationId && $profile.id) void loadCall(organizationId, callId, version);
  });

  $effect(() => {
    const expiresAt = call?.recordingExpiresAt;
    let expiryTimer: ReturnType<typeof setTimeout>;

    function checkExpiry() {
      const remaining = expiresAt ? Date.parse(expiresAt) - Date.now() : 0;
      recordingExpired = !(remaining > 0);
      if (remaining > 0) expiryTimer = setTimeout(checkExpiry, Math.min(remaining, 2_147_483_647));
    }

    checkExpiry();
    return () => clearTimeout(expiryTimer);
  });

  function isCurrentRequest(organizationId: string, requestedCallId: string, version: number) {
    return (
      !disposed &&
      version === loadVersion &&
      organizationId === $currentOrg.id &&
      requestedCallId === callId &&
      loadedKey === `${organizationId}:${$profile.id}:${requestedCallId}`
    );
  }

  function isCurrentCall(detail: PracticeCallDetail) {
    return (
      !disposed &&
      detail.id === callId &&
      detail.organizationId === $currentOrg.id &&
      call?.id === detail.id &&
      call.organizationId === detail.organizationId &&
      call.canReassignPractice
    );
  }

  async function loadCall(organizationId: string, requestedCallId: string, version: number) {
    const detail = await practiceApi.getCall(requestedCallId);
    if (!isCurrentRequest(organizationId, requestedCallId, version)) return;

    call = detail;
    notFound = !detail;
  }

  async function endAndGrade() {
    const organizationId = $currentOrg.id;
    const requestedCallId = callId;
    const version = loadVersion;
    isEnding = true;
    const ended = await practiceApi.endCall(requestedCallId);
    isEnding = false;

    if (ended && isCurrentRequest(organizationId, requestedCallId, version)) call = ended;
  }

  function updateCall(updated: PracticeCallDetail) {
    if (
      !disposed &&
      updated.id === callId &&
      updated.organizationId === call?.organizationId &&
      loadedKey === `${$currentOrg.id}:${$profile.id}:${callId}`
    ) {
      call = updated;
    }
  }

  const messages = $derived<PracticeChatMessage[]>(
    (call?.transcript ?? []).map((turn, index) => ({
      id: `turn-${index}`,
      speaker: turn.speaker,
      text: turn.text,
      pending: false,
      offsetSeconds: call?.recordingUrl ? turn.offsetSeconds : undefined
    }))
  );
  const playingMessageId = $derived(playbackTime > 0 ? activeTranscriptMessageId(messages, playbackTime) : null);
  let selectedEvidence = $state<{ callId: string; messageId: string } | null>(null);
  const evidenceMessageId = $derived(
    selectedEvidence && selectedEvidence.callId === call?.id ? selectedEvidence.messageId : null
  );

  function selectEvidence(turnIndex: number) {
    const message = messages[turnIndex];
    if (!message || !call) return;

    if (message.offsetSeconds !== undefined) playFrom(message);
    selectedEvidence = { callId: call.id, messageId: message.id };
  }

  function seekPlayback(seconds: number) {
    playbackTime = seconds;
    const media = playbackMedia;
    if (!media) {
      playbackPaused = false;
      return;
    }

    media.currentTime = seconds;
    void media.play().catch(() => {
      if (playbackMedia === media) playbackPaused = media.paused;
    });
  }

  function playFrom(message: PracticeChatMessage) {
    if (message.offsetSeconds === undefined) return;

    seekPlayback(message.offsetSeconds);
  }

  function canPlayMarker(seconds: number) {
    return Boolean(
      seconds < mediaDuration &&
        call?.status === 'ENDED' &&
        call.recordingUrl &&
        !call.recordingDeletedAt &&
        !recordingExpired &&
        call.recordingExpiresAt &&
        Date.parse(call.recordingExpiresAt) > Date.now() &&
        call.durationSeconds !== null &&
        playbackMedia &&
        Number.isInteger(seconds) &&
        seconds >= 0 &&
        seconds <= call.durationSeconds
    );
  }

  function canSeekMarker(seconds: number) {
    const media = playbackMedia;

    return (
      canPlayMarker(seconds) &&
      !!media &&
      !media.error &&
      media.readyState >= 1 &&
      Number.isFinite(media.duration) &&
      seconds < media.duration
    );
  }

  const canCapturePlayback = $derived(canPlayMarker(Math.floor(playbackTime)));
  const canPlayReviewMarker = $derived(
    call?.review?.playbackSeconds != null && canPlayMarker(call.review.playbackSeconds)
  );

  function capturePlayback() {
    const seconds = Math.floor(playbackMedia?.currentTime ?? NaN);

    return canSeekMarker(seconds) ? seconds : null;
  }

  function playReviewMarker(seconds: number) {
    if (!canSeekMarker(seconds)) return;

    seekPlayback(seconds);
  }
  const canFinish = $derived(call?.status === 'ACTIVE' && call.profileId === $profile.id);
  const returningToReport = $derived(call?.canReview ? qaReportHref : undefined);
  const canRetryAsLearner = $derived(Boolean(retryHref && !returningToReport));
</script>

<div class="flex w-full flex-col gap-3 pt-2 pb-10">
  <Button href={returningToReport ?? backHref} variant="ghost" size="sm" class="self-start">
    <ArrowLeftIcon class="size-4" />
    {returningToReport ? $t('learning_paths.qa.back_to_report') : backLabel}
  </Button>

  {#if notFound}
    <Empty title={$t('practice.errors.call_not_found')} icon={PhoneOffIcon} variant="page" />
  {:else if !call}
    <div class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
      <Skeleton class="h-40 w-full rounded-2xl" />
      <Skeleton class="h-40 w-full rounded-2xl" />
    </div>
    <div class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
      <Skeleton class="h-[560px] w-full rounded-2xl" />
      <Skeleton class="h-64 w-full rounded-2xl" />
    </div>
  {:else}
    <div class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
      <ScenarioBriefCard scenario={call.scenario} />
      <CallInfoCard {call} />
    </div>

    <div class="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
      <div class="flex min-w-0 flex-col gap-6">
        <section
          class="ui:bg-card flex h-[calc(100dvh-10rem)] min-h-[480px] min-w-0 flex-col overflow-hidden rounded-2xl border"
        >
          <CallHeader
            scenario={call.scenario}
            phase={call.status === 'ENDED' ? 'ended' : 'failed'}
            elapsedSeconds={call.durationSeconds ?? 0}
          />
          {#if call.status === 'ENDED'}
            <CallRecordingBar
              {call}
              bind:currentTime={playbackTime}
              bind:paused={playbackPaused}
              bind:media={playbackMedia}
              bind:mediaDuration
            />
          {/if}
          <CallTranscript
            customerName={call.scenario.customerName}
            {messages}
            activeMessageId={evidenceMessageId ?? playingMessageId}
            onSelectMessage={(message) => {
              selectedEvidence = null;
              playFrom(message);
            }}
          >
            {#snippet empty()}
              <p class="ui:text-muted-foreground py-10 text-center text-sm">{$t('practice.review.empty_transcript')}</p>
            {/snippet}
          </CallTranscript>
          {#if canFinish || canRetryAsLearner}
            <footer class="flex flex-wrap justify-center gap-2 border-t px-4 py-3">
              {#if canFinish}
                <Button variant="destructive" loading={isEnding} onclick={endAndGrade}>
                  {$t('practice.call.end_and_grade')}
                </Button>
              {/if}
              {#if canRetryAsLearner && retryHref}
                <Button variant={canFinish ? 'outline' : 'default'} href={retryHref(call.scenario.id)}>
                  <RotateCcwIcon class="size-4" />
                  {$t('practice.call.retry')}
                </Button>
              {/if}
            </footer>
          {/if}
        </section>
      </div>

      <aside class="flex min-w-0 flex-col gap-6">
        <CallFeedbackCard {call} onUpdated={updateCall} onEvidence={selectEvidence} />
        {#key scopeKey}
          <CallReviewCard
            {call}
            canReview={call.canReview}
            qaReportHref={returningToReport}
            onSaved={updateCall}
            isCurrent={isCurrentCall}
            {canCapturePlayback}
            {canPlayReviewMarker}
            {capturePlayback}
            onPlayMarker={playReviewMarker}
          />
        {/key}
      </aside>
    </div>
  {/if}
</div>
