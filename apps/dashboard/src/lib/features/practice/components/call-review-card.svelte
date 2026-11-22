<script lang="ts">
  import { Button } from '@cio/ui/base/button';
  import { NumberField } from '@cio/ui/custom/number-field';
  import { TextareaField } from '@cio/ui/custom/textarea-field';
  import MessageSquareQuoteIcon from '@lucide/svelte/icons/message-square-quote';

  import { t } from '$lib/utils/functions/translations';
  import { calDateDiff } from '$lib/utils/functions/date';
  import { practiceApi } from '$features/practice/api/practice.svelte';
  import { scoreToneClass } from '$features/practice/utils/practice-utils';
  import type { PracticeCallDetail, PracticeReviewDraft } from '$features/practice/utils/types';
  import SkillLevelPicker from '$features/skills/components/skill-level-picker.svelte';

  interface Props {
    call: PracticeCallDetail;
    canReview: boolean;
    onSaved: (call: PracticeCallDetail) => void;
  }

  let { call, canReview, onSaved }: Props = $props();

  let isEditing = $state(false);
  let draft = $state<PracticeReviewDraft>({ score: null, comment: '' });
  let skillLevels = $state<Record<string, number | null>>({});

  const review = $derived(call.review);
  const isEnded = $derived(call.status === 'ENDED');

  function startEditing() {
    draft.score = review?.score ?? null;
    draft.comment = review?.comment ?? '';
    skillLevels = Object.fromEntries(call.skills.map((skill) => [skill.skillId, skill.reviewLevel]));
    isEditing = true;
  }

  async function assignAgain() {
    await practiceApi.assign(call.scenario.id, [call.profileId], null, '');
  }

  async function save() {
    const levels = Object.entries(skillLevels)
      .filter((entry): entry is [string, number] => entry[1] !== null)
      .map(([skillId, level]) => ({ skillId, level }));
    const updated = await practiceApi.reviewCall(call.id, {
      score: draft.score,
      comment: draft.comment,
      skillLevels: levels
    });
    if (!updated) return;

    isEditing = false;
    onSaved(updated);
  }
</script>

{#if review || (canReview && isEnded)}
  <section class="ui:bg-card rounded-2xl border p-5" data-testid="practice-trainer-review">
    <div class="flex items-center justify-between gap-3">
      <p class="flex items-center gap-2 text-sm font-semibold">
        <MessageSquareQuoteIcon class="ui:text-primary size-4" />
        {$t('practice.trainer_review.title')}
      </p>
      {#if canReview && isEnded && !isEditing}
        <span class="flex gap-2">
          <Button
            size="xs"
            variant="ghost"
            loading={practiceApi.isAssigning}
            onclick={assignAgain}
            testId="practice-assign-again"
          >
            {$t('practice.assign.again')}
          </Button>
          <Button size="xs" variant="outline" onclick={startEditing} testId="practice-trainer-review-edit">
            {$t(review ? 'practice.trainer_review.edit' : 'practice.trainer_review.add')}
          </Button>
        </span>
      {/if}
    </div>

    {#if isEditing}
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
      <p class="ui:text-muted-foreground mt-2 text-xs">
        {$t('practice.trainer_review.by', {
          name: review.reviewerName ?? $t('practice.trainer_review.unknown_reviewer'),
          time: calDateDiff(review.reviewedAt)
        })}
      </p>
    {:else}
      <p class="ui:text-muted-foreground mt-2 text-xs">{$t('practice.trainer_review.empty')}</p>
    {/if}
  </section>
{/if}
