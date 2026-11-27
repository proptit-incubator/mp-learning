<script lang="ts">
  import { Button } from '@cio/ui/base/button';
  import { currentOrg } from '$lib/utils/store/org';
  import { profile } from '$lib/utils/store/user';
  import { NumberField } from '@cio/ui/custom/number-field';
  import { TextareaField } from '@cio/ui/custom/textarea-field';
  import MessageSquareQuoteIcon from '@lucide/svelte/icons/message-square-quote';

  import { t } from '$lib/utils/functions/translations';
  import { calDateDiff } from '$lib/utils/functions/date';
  import { practiceApi } from '$features/practice/api/practice.svelte';
  import { formatCallDuration, scoreToneClass } from '$features/practice/utils/practice-utils';
  import type {
    PracticeCallDetail,
    PracticeReviewChecklistItem,
    PracticeReviewDraft
  } from '$features/practice/utils/types';
  import SkillLevelPicker from '$features/skills/components/skill-level-picker.svelte';
  import ReassignPracticeDialog from './reassign-practice-dialog.svelte';

  interface Props {
    call: PracticeCallDetail;
    canReview: boolean;
    onSaved: (call: PracticeCallDetail) => void;
    isCurrent: (call: PracticeCallDetail) => boolean;
    qaReportHref?: string;
    canCapturePlayback: boolean;
    canPlayReviewMarker: boolean;
    capturePlayback: () => number | null;
    onPlayMarker: (seconds: number) => void;
  }

  let {
    call,
    canReview,
    onSaved,
    isCurrent,
    qaReportHref,
    canCapturePlayback,
    canPlayReviewMarker,
    capturePlayback,
    onPlayMarker
  }: Props = $props();

  let receiptStatus = $state<'idle' | 'saving' | 'error' | 'updated'>('idle');
  let isEditing = $state(false);
  let draft = $state<PracticeReviewDraft>({ score: null, comment: '' });
  let skillLevels = $state<Record<string, number | null>>({});
  let checklistSaveError = $state(false);
  let qaOutcome = $state<'PASSED' | 'FAILED' | undefined>(undefined);

  const checklistChoices = [
    { mark: 'ACHIEVED', key: 'practice.review_checklist.achieved' },
    { mark: 'NEEDS_COACHING', key: 'practice.review_checklist.needs_coaching' },
    { mark: 'NOT_OBSERVED', key: 'practice.review_checklist.not_observed' },
    { mark: null, key: 'practice.review_checklist.unmarked' }
  ] as const;

  const review = $derived(call.review);
  const isEnded = $derived(call.status === 'ENDED');
  const checklist = $derived(canReview && isEnded ? call.reviewChecklist : undefined);
  const markedCount = $derived(draft.checklist?.filter((item) => item.mark !== null).length ?? 0);
  const draftPlaybackSeconds = $derived(
    draft.playbackSeconds === undefined ? (review?.playbackSeconds ?? null) : draft.playbackSeconds
  );

  async function markSeen() {
    const receipt = call.feedbackReceipt;
    if (!receipt || receipt.seen || receiptStatus === 'saving') return;

    const detail = call;
    const ownerId = $profile.id;
    const organizationId = $currentOrg.id;
    if (detail.profileId !== ownerId || detail.organizationId !== organizationId) return;

    receiptStatus = 'saving';
    const result = await practiceApi.markFeedbackSeen(detail.id, receipt.reviewedAt);
    const isCurrentReceipt = () =>
      $profile.id === ownerId &&
      $currentOrg.id === organizationId &&
      call.id === detail.id &&
      call.feedbackReceipt?.reviewedAt === receipt.reviewedAt;
    if (!isCurrentReceipt()) return;

    if (result.data) {
      onSaved({ ...call, feedbackReceipt: result.data });
      receiptStatus = 'idle';
      return;
    }

    if (result.conflict) {
      const refreshed = await practiceApi.getCall(detail.id);
      if (!isCurrentReceipt()) return;

      if (refreshed?.feedbackReceipt) {
        onSaved(refreshed);
        receiptStatus = 'updated';
        return;
      }
    }

    receiptStatus = 'error';
  }

  function startEditing() {
    qaOutcome = call.feedback?.qaOutcome;
    draft.score = review?.score ?? null;
    draft.comment = review?.comment ?? '';
    draft.playbackSeconds = undefined;
    draft.checklist = checklist?.items.map((item) => ({ ...item }));
    checklistSaveError = false;
    skillLevels = Object.fromEntries(call.skills.map((skill) => [skill.skillId, skill.reviewLevel]));
    isEditing = true;
  }

  function checklistMarkKey(mark: PracticeReviewChecklistItem['mark']) {
    return checklistChoices.find((choice) => choice.mark === mark)!.key;
  }

  function attachPlayback() {
    const seconds = capturePlayback();
    if (seconds !== null) draft.playbackSeconds = seconds;
  }

  async function save() {
    if (!canReview || !isEnded || practiceApi.isSavingReview) return;

    checklistSaveError = false;
    const detail = call;
    const submittedChecklist = checklist?.saved || markedCount > 0 ? draft.checklist : undefined;
    const levels = Object.entries(skillLevels)
      .filter((entry): entry is [string, number] => entry[1] !== null)
      .map(([skillId, level]) => ({ skillId, level }));
    const updated = await practiceApi.reviewCall(detail.id, {
      score: draft.score,
      comment: draft.comment,
      playbackSeconds: draft.playbackSeconds,
      checklist: submittedChecklist,
      skillLevels: levels,
      qaOutcome
    });
    if (!updated) {
      checklistSaveError = submittedChecklist !== undefined;
      return;
    }

    isEditing = false;
    onSaved(updated);
  }
</script>

{#if review || (canReview && isEnded)}
  <section class="ui:bg-card rounded-2xl border p-5" data-testid="practice-trainer-review">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="flex items-center gap-2 text-sm font-semibold">
        <MessageSquareQuoteIcon class="ui:text-primary size-4" />
        {$t('practice.trainer_review.title')}
      </p>
      {#if canReview && isEnded && !isEditing}
        <span class="flex flex-wrap gap-2">
          {#if call.canReassignPractice && isCurrent(call)}
            {#key `${call.organizationId}:${call.id}`}
              <ReassignPracticeDialog {call} {isCurrent} />
            {/key}
          {/if}
          <Button size="xs" variant="outline" onclick={startEditing} testId="practice-trainer-review-edit">
            {$t(review ? 'practice.trainer_review.edit' : 'practice.trainer_review.add')}
          </Button>
        </span>
      {/if}
    </div>

    {#if isEditing && canReview && isEnded}
      {#if call.feedback?.criticalFindings?.length && !call.feedback.qaOutcome}
        <div class="mt-4 space-y-2">
          <p class="text-sm font-medium">{$t('learning_coach.qa_decision')}</p>
          <div class="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={qaOutcome === 'PASSED' ? 'default' : 'outline'}
              aria-pressed={qaOutcome === 'PASSED'}
              onclick={() => (qaOutcome = 'PASSED')}
            >
              {$t('learning_coach.qa_passed')}
            </Button>
            <Button
              size="sm"
              variant={qaOutcome === 'FAILED' ? 'default' : 'outline'}
              aria-pressed={qaOutcome === 'FAILED'}
              onclick={() => (qaOutcome = 'FAILED')}
            >
              {$t('learning_coach.qa_failed')}
            </Button>
          </div>
          <p class="ui:text-muted-foreground text-xs">{$t('learning_coach.qa_decision_hint')}</p>
        </div>
      {/if}
      <div class="mt-3 flex flex-col gap-3">
        {#if call.skills.length}
          <div>
            <p class="text-sm font-medium">{$t('skills.call.review_title')}</p>
            <p class="ui:text-muted-foreground mb-2 text-xs">{$t('skills.call.review_hint')}</p>
            <div class="space-y-4">
              {#each call.skills as skill (skill.skillId)}
                <div>
                  <p class="mb-1 text-sm">{skill.name}</p>
                  <SkillLevelPicker
                    bind:value={skillLevels[skill.skillId]}
                    levelDescriptors={skill.levelDescriptors}
                    targetLevel={call.passLevel}
                    name={`review-${call.id}-${skill.skillId}`}
                  />
                </div>
              {/each}
            </div>
          </div>
        {:else}
          <NumberField
            label={$t('practice.trainer_review.score')}
            helperMessage={$t('practice.trainer_review.score_helper')}
            bind:value={draft.score}
            min={0}
            max={100}
            integer
            allowEmpty
            errorMessage={practiceApi.errors.score ?? ''}
          />
        {/if}
        <TextareaField
          label={$t('practice.trainer_review.comment')}
          placeholder={$t('practice.trainer_review.comment_placeholder')}
          bind:value={draft.comment}
          rows={4}
          errorMessage={practiceApi.errors.comment ?? ''}
        />

        <div class="flex flex-col gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              class="h-auto min-h-9 whitespace-normal"
              disabled={!canCapturePlayback || practiceApi.isSavingReview}
              onclick={attachPlayback}
              testId="practice-review-playback-attach"
            >
              {$t('practice.trainer_review.attach_playback')}
            </Button>
            {#if draftPlaybackSeconds !== null}
              <span class="text-sm font-medium tabular-nums" data-testid="practice-review-playback-draft">
                {formatCallDuration(draftPlaybackSeconds)}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={practiceApi.isSavingReview}
                onclick={() => (draft.playbackSeconds = null)}
                testId="practice-review-playback-clear"
              >
                {$t('practice.trainer_review.clear_playback')}
              </Button>
            {/if}
          </div>
          {#if !canCapturePlayback}
            <p class="ui:text-muted-foreground text-xs">{$t('practice.trainer_review.capture_unavailable')}</p>
          {/if}
        </div>

        {#if checklist && draft.checklist?.length}
          <section class="ui:bg-muted/30 rounded-xl border" data-testid="practice-review-checklist">
            <div class="flex flex-wrap items-start justify-between gap-2 p-3 sm:p-4">
              <div class="min-w-0 flex-1">
                <h3 class="text-sm font-semibold">{$t('practice.review_checklist.title')}</h3>
                <p class="ui:text-muted-foreground mt-1 text-xs leading-relaxed">
                  {$t('practice.review_checklist.hint')}
                </p>
              </div>
              <span
                class="ui:bg-background rounded-full border px-2 py-1 text-xs font-medium tabular-nums"
                aria-live="polite"
              >
                {$t('practice.review_checklist.progress', { count: markedCount, total: draft.checklist.length })}
              </span>
            </div>
            {#each draft.checklist as item (item.label)}
              <div class="ui:bg-background space-y-2 border-t p-3 sm:p-4">
                <p class="text-sm font-medium break-words">{item.label}</p>
                <div class="grid grid-cols-2 gap-1.5" role="group" aria-label={item.label}>
                  {#each checklistChoices as choice (choice.key)}
                    <Button
                      type="button"
                      size="sm"
                      variant={item.mark === choice.mark ? 'secondary' : 'outline'}
                      class="h-auto min-h-10 text-xs whitespace-normal {item.mark === choice.mark
                        ? 'ui:ring-primary ring-1'
                        : ''}"
                      aria-pressed={item.mark === choice.mark}
                      testId={`practice-review-checklist-${choice.mark?.toLowerCase().replaceAll('_', '-') ?? 'unmarked'}`}
                      disabled={practiceApi.isSavingReview}
                      onclick={() => (item.mark = choice.mark)}
                    >
                      {$t(choice.key)}
                    </Button>
                  {/each}
                </div>
              </div>
            {/each}
            {#if checklistSaveError}
              <p class="ui:text-destructive border-t p-3 text-xs" role="alert">
                {$t('practice.review_checklist.save_failed')}
              </p>
            {/if}
          </section>
        {/if}

        <div class="flex justify-end gap-2">
          <Button size="sm" variant="outline" onclick={() => (isEditing = false)}>
            {$t('practice.trainer_review.cancel')}
          </Button>
          <Button size="sm" loading={practiceApi.isSavingReview} onclick={save} testId="practice-trainer-review-save">
            {$t('practice.trainer_review.save')}
          </Button>
        </div>
      </div>
    {:else if review}
      {#if review.score !== null}
        <p class="mt-3 text-2xl font-bold tabular-nums {scoreToneClass(review.score)}">
          {review.score}<span class="ui:text-muted-foreground text-sm font-medium"
            >{$t('practice.feedback.score_suffix')}</span
          >
        </p>
      {/if}
      {#if review.comment}
        <p class="mt-2 text-sm leading-relaxed whitespace-pre-line">{review.comment}</p>
      {/if}
      {#if review.playbackSeconds != null}
        {@const seconds = review.playbackSeconds}
        <div class="mt-3 flex flex-wrap items-center gap-2" data-testid="practice-review-playback-marker">
          <span class="text-sm font-medium tabular-nums">
            {$t('practice.trainer_review.playback_at', { time: formatCallDuration(seconds) })}
          </span>
          {#if canPlayReviewMarker}
            <Button
              size="sm"
              variant="outline"
              onclick={() => onPlayMarker(seconds)}
              testId="practice-review-playback-play"
            >
              {$t('practice.trainer_review.play_from')}
            </Button>
          {:else}
            <p class="ui:text-muted-foreground w-full text-xs">{$t('practice.trainer_review.playback_unavailable')}</p>
          {/if}
        </div>
      {/if}
      {#if checklist?.saved}
        <section class="ui:bg-muted/30 mt-4 rounded-xl border" data-testid="practice-review-checklist-saved">
          <div class="p-3 sm:p-4">
            <h3 class="text-sm font-semibold">{$t('practice.review_checklist.title')}</h3>
            <p class="ui:text-muted-foreground mt-1 text-xs">{$t('practice.review_checklist.saved_hint')}</p>
          </div>
          {#each checklist.items as item (item.label)}
            <div class="ui:bg-background flex flex-wrap items-start justify-between gap-2 border-t p-3 sm:px-4">
              <p class="min-w-0 flex-1 text-sm break-words">{item.label}</p>
              <span class="ui:bg-muted max-w-full rounded-md border px-2 py-1 text-xs font-medium"
                >{$t(checklistMarkKey(item.mark))}</span
              >
            </div>
          {/each}
        </section>
      {/if}
      <p class="ui:text-muted-foreground mt-2 text-xs">
        {$t('practice.trainer_review.by', {
          name: review.reviewerName ?? $t('practice.trainer_review.unknown_reviewer'),
          time: calDateDiff(review.reviewedAt)
        })}
      </p>
      {#if call.feedbackReceipt && call.profileId === $profile.id && call.organizationId === $currentOrg.id}
        <div class="mt-4 grid gap-2 border-t pt-3 sm:justify-items-start" data-testid="practice-feedback-receipt">
          {#if call.feedbackReceipt.seen}
            <p class="ui:text-muted-foreground text-sm" role="status" data-testid="practice-feedback-seen">
              {$t('practice.coaching_feedback.seen_saved')}
            </p>
          {:else}
            {#if receiptStatus === 'updated'}
              <p class="ui:text-muted-foreground text-sm" role="status">{$t('practice.coaching_feedback.updated')}</p>
            {:else if receiptStatus === 'error'}
              <p class="ui:text-destructive text-sm" role="alert">{$t('practice.coaching_feedback.save_error')}</p>
            {/if}
            <Button
              size="sm"
              variant="outline"
              class="min-h-11 w-full sm:w-auto"
              loading={receiptStatus === 'saving'}
              disabled={receiptStatus === 'saving'}
              onclick={markSeen}
              testId="practice-feedback-mark-seen"
            >
              {$t('practice.coaching_feedback.mark_seen')}
            </Button>
          {/if}
        </div>
      {/if}
      {#if canReview && qaReportHref}
        <div class="mt-4 grid gap-2 border-t pt-3 sm:justify-items-start">
          {#if call.hasQaReviewEvidence}
            <p class="ui:text-muted-foreground text-xs">{$t('learning_paths.qa.after_call_review')}</p>
            <Button href={qaReportHref} class="min-h-10 whitespace-normal" testId="practice-return-to-path-qa">
              {$t('learning_paths.qa.continue_signoff')}
            </Button>
          {:else}
            <p class="ui:text-muted-foreground text-xs" data-testid="practice-review-not-ready-for-qa">
              {$t('learning_paths.qa.add_review_evidence')}
            </p>
          {/if}
        </div>
      {/if}
    {:else}
      <p class="ui:text-muted-foreground mt-2 text-xs">{$t('practice.trainer_review.empty')}</p>
    {/if}
  </section>
{/if}
