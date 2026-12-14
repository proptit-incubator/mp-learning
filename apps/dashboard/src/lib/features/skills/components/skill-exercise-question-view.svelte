<script lang="ts">
  import * as RadioGroup from '@cio/ui/base/radio-group';
  import { Checkbox } from '@cio/ui/base/checkbox';
  import { Textarea } from '@cio/ui/base/textarea';
  import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
  import CircleXIcon from '@lucide/svelte/icons/circle-x';

  import { t } from '$lib/utils/functions/translations';
  import type { LearnerSkillExerciseQuestion } from '../api/skill-exercises.svelte';

  interface Props {
    question: LearnerSkillExerciseQuestion;
    index: number;
    answer: string[] | string | undefined;
    /** Grading of this question, when the shown attempt has one. */
    feedback?: { score: number; comment: string } | null;
    readonly?: boolean;
  }

  let { question, index, answer = $bindable(), feedback = null, readonly = false }: Props = $props();

  const chosen = $derived(Array.isArray(answer) ? answer : []);
  const scorePercent = $derived(feedback ? Math.round(feedback.score * 100) : 0);
  const isCorrect = $derived(feedback !== null && feedback.score >= 1);

  function toggle(optionId: string, checked: boolean) {
    const others = chosen.filter((id) => id !== optionId);
    answer = checked ? [...others, optionId] : others;
  }
</script>

<article class="ui:bg-card space-y-3 rounded-2xl border p-5" data-testid="skill-exercise-question">
  <header class="flex items-start gap-3">
    <span
      class="ui:bg-muted flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums"
    >
      {index + 1}
    </span>
    <div class="min-w-0 flex-1">
      <p class="text-sm font-medium whitespace-pre-line">{question.prompt}</p>
      <p class="ui:text-muted-foreground mt-1 text-xs">
        {$t(`skill_exercises.question_types.${question.type}`)} · {$t('skill_exercises.points', {
          count: question.points
        })}
      </p>
    </div>
    {#if feedback}
      {#if question.type === 'ESSAY'}
        <span class="ui:bg-muted rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums">{scorePercent}%</span>
      {:else if isCorrect}
        <CircleCheckIcon
          size={20}
          class="shrink-0 text-emerald-600"
          aria-label={$t('skill_exercises.attempt.correct')}
        />
      {:else}
        <CircleXIcon size={20} class="shrink-0 text-rose-600" aria-label={$t('skill_exercises.attempt.incorrect')} />
      {/if}
    {/if}
  </header>

  {#if question.type === 'ESSAY'}
    <Textarea
      value={typeof answer === 'string' ? answer : ''}
      oninput={(event) => (answer = event.currentTarget.value)}
      rows={5}
      disabled={readonly}
      placeholder={$t('skill_exercises.attempt.essay_placeholder')}
    />
  {:else if question.type === 'SINGLE'}
    <RadioGroup.Root
      value={chosen[0] ?? ''}
      onValueChange={(value) => (answer = value ? [value] : [])}
      disabled={readonly}
      class="gap-2"
    >
      {#each question.options as option (option.id)}
        <label
          class="flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm {chosen.includes(
            option.id
          )
            ? 'ui:border-primary/60 ui:bg-primary/5'
            : ''}"
        >
          <RadioGroup.Item value={option.id} />
          <span>{option.text}</span>
        </label>
      {/each}
    </RadioGroup.Root>
  {:else}
    <div class="grid gap-2">
      {#each question.options as option (option.id)}
        <label
          class="flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm {chosen.includes(
            option.id
          )
            ? 'ui:border-primary/60 ui:bg-primary/5'
            : ''}"
        >
          <Checkbox
            checked={chosen.includes(option.id)}
            disabled={readonly}
            onCheckedChange={(checked) => toggle(option.id, checked === true)}
          />
          <span>{option.text}</span>
        </label>
      {/each}
    </div>
  {/if}

  {#if feedback?.comment}
    <p class="ui:bg-muted/50 rounded-xl px-3 py-2 text-sm">{feedback.comment}</p>
  {/if}
</article>
