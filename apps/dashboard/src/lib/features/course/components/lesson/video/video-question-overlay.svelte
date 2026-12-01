<script lang="ts">
  import { onMount } from 'svelte';
  import { Button } from '@cio/ui/base/button';
  import { Checkbox } from '@cio/ui/base/checkbox';
  import { Label } from '@cio/ui/base/label';
  import * as RadioGroup from '@cio/ui/base/radio-group';
  import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
  import CircleXIcon from '@lucide/svelte/icons/circle-x';
  import { t } from '$lib/utils/functions/translations';
  import type { LearnerVideoQuestion, VideoQuestionAnswerResult } from '$features/course/utils/types';

  interface Props {
    question: LearnerVideoQuestion;
    onSubmit: (optionIds: string[]) => Promise<VideoQuestionAnswerResult | null>;
    onContinue: () => void;
    onRewatch: () => void;
  }

  let { question, onSubmit, onContinue, onRewatch }: Props = $props();

  let selectedIds = $state<string[]>([]);
  let status = $state<'answering' | 'wrong' | 'correct'>('answering');
  let explanation = $state('');
  let isSubmitting = $state(false);
  let container: HTMLDivElement | undefined = $state();

  const titleId = $derived(`video-question-title-${question.id}`);
  const singleSelection = $derived(selectedIds[0] ?? '');

  onMount(() => {
    container?.focus();
  });

  function toggleOption(optionId: string, checked: boolean) {
    selectedIds = checked ? [...selectedIds, optionId] : selectedIds.filter((selectedId) => selectedId !== optionId);
    status = 'answering';
  }

  function selectSingle(optionId: string) {
    selectedIds = [optionId];
    status = 'answering';
  }

  async function submit() {
    if (selectedIds.length === 0 || isSubmitting) return;

    isSubmitting = true;
    const result = await onSubmit(selectedIds);
    isSubmitting = false;
    if (!result) return;

    status = result.correct ? 'correct' : 'wrong';
    explanation = result.explanation;
  }
</script>

<div class="absolute inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6">
  <div
    bind:this={container}
    role="dialog"
    aria-modal="true"
    aria-labelledby={titleId}
    tabindex="-1"
    class="ui:bg-background ui:text-foreground ui:border-border flex max-h-full w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-xl border p-4 shadow-lg outline-none sm:p-6"
  >
    <div class="space-y-1">
      <p class="ui:text-muted-foreground text-xs font-medium tracking-wide uppercase">
        {$t('course.navItem.lessons.video_questions.overlay.eyebrow')}
      </p>
      <h3 id={titleId} class="text-base leading-snug font-semibold whitespace-pre-line">{question.prompt}</h3>
      <p class="ui:text-muted-foreground text-xs">
        {question.multiple
          ? $t('course.navItem.lessons.video_questions.overlay.pick_all')
          : $t('course.navItem.lessons.video_questions.overlay.pick_one')}
      </p>
    </div>

    {#if question.multiple}
      <ul class="space-y-2" aria-labelledby={titleId}>
        {#each question.options as option (option.id)}
          <li class="ui:border-border flex items-center gap-3 rounded-lg border px-3 py-2">
            <Checkbox
              id="{titleId}-{option.id}"
              checked={selectedIds.includes(option.id)}
              disabled={status === 'correct'}
              onCheckedChange={(checked) => toggleOption(option.id, checked === true)}
            />
            <Label for="{titleId}-{option.id}" class="flex-1 cursor-pointer font-normal">{option.label}</Label>
          </li>
        {/each}
      </ul>
    {:else}
      <RadioGroup.Root
        value={singleSelection}
        onValueChange={selectSingle}
        disabled={status === 'correct'}
        class="space-y-2"
        aria-labelledby={titleId}
      >
        {#each question.options as option (option.id)}
          <div class="ui:border-border flex items-center gap-3 rounded-lg border px-3 py-2">
            <RadioGroup.Item value={option.id} id="{titleId}-{option.id}" />
            <Label for="{titleId}-{option.id}" class="flex-1 cursor-pointer font-normal">{option.label}</Label>
          </div>
        {/each}
      </RadioGroup.Root>
    {/if}

    <div aria-live="polite">
      {#if status === 'wrong'}
        <p class="flex items-start gap-2 text-sm text-red-600 dark:text-red-400">
          <CircleXIcon class="mt-0.5 size-4 shrink-0" />
          {$t('course.navItem.lessons.video_questions.overlay.wrong')}
        </p>
      {:else if status === 'correct'}
        <div class="space-y-1 text-sm">
          <p class="flex items-start gap-2 font-medium text-green-700 dark:text-green-400">
            <CircleCheckIcon class="mt-0.5 size-4 shrink-0" />
            {$t('course.navItem.lessons.video_questions.overlay.correct')}
          </p>
          {#if explanation}
            <p class="ui:text-muted-foreground whitespace-pre-line">{explanation}</p>
          {/if}
        </div>
      {/if}
    </div>

    <div class="flex flex-wrap justify-end gap-2">
      {#if status === 'correct'}
        <Button onclick={onContinue}>{$t('course.navItem.lessons.video_questions.overlay.continue')}</Button>
      {:else}
        {#if status === 'wrong'}
          <Button variant="outline" onclick={onRewatch}>
            {$t('course.navItem.lessons.video_questions.overlay.rewatch')}
          </Button>
        {/if}
        <Button onclick={submit} loading={isSubmitting} disabled={selectedIds.length === 0}>
          {$t('course.navItem.lessons.video_questions.overlay.submit')}
        </Button>
      {/if}
    </div>
  </div>
</div>
