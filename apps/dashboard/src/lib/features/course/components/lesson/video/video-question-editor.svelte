<script lang="ts">
  import * as Field from '@cio/ui/base/field';
  import { Button } from '@cio/ui/base/button';
  import { Checkbox } from '@cio/ui/base/checkbox';
  import { Input } from '@cio/ui/base/input';
  import { Textarea } from '@cio/ui/base/textarea';
  import { IconButton } from '@cio/ui/custom/icon-button';
  import { FieldDraft } from '@cio/ui/hooks/field-draft.svelte';
  import { LESSON_VIDEO_QUESTION_MAX_OPTIONS } from '@cio/utils/validation/lesson';
  import ClockIcon from '@lucide/svelte/icons/clock';
  import PlusIcon from '@lucide/svelte/icons/plus';
  import Trash2Icon from '@lucide/svelte/icons/trash-2';
  import XIcon from '@lucide/svelte/icons/x';
  import { t } from '$lib/utils/functions/translations';
  import type {
    VideoQuestionDraft,
    VideoQuestionDraftError,
    VideoQuestionOptionDraft
  } from '$features/course/utils/types';
  import { formatVideoDuration } from './video-card-utils';
  import { createVideoQuestionOptionDraft, parseVideoTimestamp } from './video-question-utils';

  interface Props {
    question: VideoQuestionDraft;
    index: number;
    errors: VideoQuestionDraftError[];
    currentTimeSeconds: number;
    onChange: (next: VideoQuestionDraft) => void;
    onTimeCommitted: () => void;
    onRemove: () => void;
    onSeek: (seconds: number) => void;
  }

  let { question, index, errors, currentTimeSeconds, onChange, onTimeCommitted, onRemove, onSeek }: Props = $props();

  const fieldId = $derived(`video-question-${question.key}`);

  const timeDraft = new FieldDraft<number>({
    value: () => question.atSeconds,
    format: (seconds) => formatVideoDuration(seconds) ?? '0:00',
    parse: parseVideoTimestamp,
    normalize: parseVideoTimestamp,
    onChange: (atSeconds) => onChange({ ...question, atSeconds }),
    onCommit: () => onTimeCommitted()
  });

  function updateOption(optionId: string, patch: Partial<VideoQuestionOptionDraft>) {
    const options = question.options.map((option) => (option.id === optionId ? { ...option, ...patch } : option));
    onChange({ ...question, options });
  }

  function addOption() {
    const options = [...question.options, createVideoQuestionOptionDraft()];
    onChange({ ...question, options });
  }

  function removeOption(optionId: string) {
    const options = question.options.filter((option) => option.id !== optionId);
    onChange({ ...question, options });
  }

  function useCurrentTime() {
    onChange({ ...question, atSeconds: Math.floor(currentTimeSeconds) });
    onTimeCommitted();
  }

  const hasError = (code: VideoQuestionDraftError) => errors.includes(code);
</script>

<Field.Set class="ui:border-border rounded-lg border p-4">
  <div class="flex items-center justify-between gap-2">
    <Field.Legend class="mb-0">
      {$t('course.navItem.lessons.video_questions.question_heading', { number: index + 1 })}
    </Field.Legend>
    <IconButton
      variant="ghost"
      aria-label={$t('course.navItem.lessons.video_questions.delete_question')}
      onclick={onRemove}
    >
      <Trash2Icon size={16} />
    </IconButton>
  </div>

  <Field.Group class="gap-4">
    <Field.Field>
      <Field.Label for="{fieldId}-time">{$t('course.navItem.lessons.video_questions.time_label')}</Field.Label>
      <div class="flex flex-wrap items-center gap-2">
        <Input
          id="{fieldId}-time"
          class="w-28"
          inputmode="numeric"
          placeholder="0:00"
          value={timeDraft.draft}
          aria-invalid={hasError('time_invalid') || hasError('time_past_end')}
          oninput={(event) => timeDraft.input(event.currentTarget.value)}
          onblur={() => timeDraft.commit()}
        />
        <Button variant="outline" size="sm" onclick={useCurrentTime}>
          <ClockIcon class="size-4" />
          {$t('course.navItem.lessons.video_questions.use_current_time')}
        </Button>
        <Button variant="ghost" size="sm" onclick={() => onSeek(question.atSeconds)}>
          {$t('course.navItem.lessons.video_questions.jump_to_time')}
        </Button>
      </div>
      {#if hasError('time_invalid')}
        <Field.Error>{$t('course.navItem.lessons.video_questions.errors.time_invalid')}</Field.Error>
      {/if}
      {#if hasError('time_past_end')}
        <Field.Error>{$t('course.navItem.lessons.video_questions.errors.time_past_end')}</Field.Error>
      {/if}
    </Field.Field>

    <Field.Field>
      <Field.Label for="{fieldId}-prompt">{$t('course.navItem.lessons.video_questions.prompt_label')}</Field.Label>
      <Textarea
        id="{fieldId}-prompt"
        rows={2}
        value={question.prompt}
        placeholder={$t('course.navItem.lessons.video_questions.prompt_placeholder')}
        aria-invalid={hasError('prompt_required')}
        oninput={(event) => onChange({ ...question, prompt: event.currentTarget.value })}
      />
      {#if hasError('prompt_required')}
        <Field.Error>{$t('course.navItem.lessons.video_questions.errors.prompt_required')}</Field.Error>
      {/if}
    </Field.Field>

    <Field.Field>
      <Field.Label>{$t('course.navItem.lessons.video_questions.options_label')}</Field.Label>
      <Field.Description>{$t('course.navItem.lessons.video_questions.options_hint')}</Field.Description>
      <ul class="space-y-2">
        {#each question.options as option, optionIndex (option.id)}
          <li class="flex items-center gap-2">
            <Checkbox
              id="{fieldId}-correct-{option.id}"
              checked={option.isCorrect}
              aria-label={$t('course.navItem.lessons.video_questions.correct_label')}
              onCheckedChange={(checked) => updateOption(option.id, { isCorrect: checked === true })}
            />
            <Input
              class="flex-1"
              value={option.label}
              placeholder={$t('course.navItem.lessons.video_questions.option_placeholder', {
                number: optionIndex + 1
              })}
              aria-label={$t('course.navItem.lessons.video_questions.option_placeholder', {
                number: optionIndex + 1
              })}
              oninput={(event) => updateOption(option.id, { label: event.currentTarget.value })}
            />
            <IconButton
              variant="ghost"
              disabled={question.options.length <= 2}
              aria-label={$t('course.navItem.lessons.video_questions.remove_option')}
              onclick={() => removeOption(option.id)}
            >
              <XIcon size={14} />
            </IconButton>
          </li>
        {/each}
      </ul>
      {#if question.options.length < LESSON_VIDEO_QUESTION_MAX_OPTIONS}
        <Button variant="ghost" size="sm" class="self-start" onclick={addOption}>
          <PlusIcon class="size-4" />
          {$t('course.navItem.lessons.video_questions.add_option')}
        </Button>
      {/if}
      {#if hasError('option_label_required')}
        <Field.Error>{$t('course.navItem.lessons.video_questions.errors.option_label_required')}</Field.Error>
      {/if}
      {#if hasError('options_count')}
        <Field.Error>{$t('course.navItem.lessons.video_questions.errors.options_count')}</Field.Error>
      {/if}
      {#if hasError('correct_required')}
        <Field.Error>{$t('course.navItem.lessons.video_questions.errors.correct_required')}</Field.Error>
      {/if}
    </Field.Field>

    <Field.Field>
      <Field.Label for="{fieldId}-explanation">
        {$t('course.navItem.lessons.video_questions.explanation_label')}
      </Field.Label>
      <Textarea
        id="{fieldId}-explanation"
        rows={2}
        value={question.explanation}
        placeholder={$t('course.navItem.lessons.video_questions.explanation_placeholder')}
        oninput={(event) => onChange({ ...question, explanation: event.currentTarget.value })}
      />
    </Field.Field>
  </Field.Group>
</Field.Set>
