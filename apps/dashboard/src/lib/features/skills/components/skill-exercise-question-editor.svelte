<script lang="ts">
  import * as Select from '@cio/ui/base/select';
  import { Button } from '@cio/ui/base/button';
  import { Checkbox } from '@cio/ui/base/checkbox';
  import { Input } from '@cio/ui/base/input';
  import { Textarea } from '@cio/ui/base/textarea';
  import {
    SKILL_EXERCISE_QUESTION_TYPES,
    type TSkillExerciseQuestion,
    type TSkillExerciseQuestionType
  } from '@cio/utils/validation/skills';
  import PlusIcon from '@lucide/svelte/icons/plus';
  import Trash2Icon from '@lucide/svelte/icons/trash-2';
  import XIcon from '@lucide/svelte/icons/x';

  import { t } from '$lib/utils/functions/translations';

  interface Props {
    question: TSkillExerciseQuestion;
    index: number;
    /** Validation messages keyed by field path, e.g. `questions.0.prompt`. */
    errors: Record<string, string>;
    onremove: () => void;
  }

  let { question = $bindable(), index, errors, onremove }: Props = $props();

  const MAX_OPTIONS = 10;
  const path = $derived(`questions.${index}`);
  const optionError = $derived(
    errors[`${path}.options`] ??
      Object.entries(errors).find(([key]) => key.startsWith(`${path}.options.`))?.[1] ??
      errors[`${path}.correctOptionIds`]
  );

  function setType(value: string) {
    const type = value as TSkillExerciseQuestionType;
    question.type = type;
    if (type === 'SINGLE') question.correctOptionIds = question.correctOptionIds.slice(0, 1);
    if (type !== 'ESSAY' && question.options.length < 2) {
      question.options = [
        ...question.options,
        ...Array.from({ length: 2 - question.options.length }, () => ({ id: crypto.randomUUID(), text: '' }))
      ];
    }
  }

  function toggleCorrect(optionId: string, checked: boolean) {
    if (question.type === 'SINGLE') {
      question.correctOptionIds = checked ? [optionId] : [];

      return;
    }

    const others = question.correctOptionIds.filter((id) => id !== optionId);
    question.correctOptionIds = checked ? [...others, optionId] : others;
  }

  function addOption() {
    question.options = [...question.options, { id: crypto.randomUUID(), text: '' }];
  }

  function removeOption(optionId: string) {
    question.options = question.options.filter((option) => option.id !== optionId);
    question.correctOptionIds = question.correctOptionIds.filter((id) => id !== optionId);
  }
</script>

<div class="ui:bg-card space-y-3 rounded-xl border p-4" data-testid="skill-exercise-question-editor">
  <div class="flex flex-wrap items-center gap-2">
    <span class="text-sm font-semibold">{$t('skill_exercises.admin.question_number', { number: index + 1 })}</span>
    <Select.Root type="single" value={question.type} onValueChange={setType}>
      <Select.Trigger class="h-8 w-44" aria-label={$t('skill_exercises.admin.question_type')}>
        {$t(`skill_exercises.question_types.${question.type}`)}
      </Select.Trigger>
      <Select.Content>
        {#each SKILL_EXERCISE_QUESTION_TYPES as type (type)}
          <Select.Item value={type}>{$t(`skill_exercises.question_types.${type}`)}</Select.Item>
        {/each}
      </Select.Content>
    </Select.Root>
    <label class="ui:text-muted-foreground ml-auto flex items-center gap-2 text-xs">
      {$t('skill_exercises.admin.points')}
      <Input type="number" min="1" max="100" class="h-8 w-20" bind:value={question.points} />
    </label>
    <Button variant="ghost" size="icon-sm" onclick={onremove} aria-label={$t('skill_exercises.admin.remove_question')}>
      <Trash2Icon size={15} />
    </Button>
  </div>

  <div>
    <Textarea
      bind:value={question.prompt}
      rows={2}
      placeholder={$t('skill_exercises.admin.prompt_placeholder')}
      aria-label={$t('skill_exercises.admin.prompt')}
    />
    {#if errors[`${path}.prompt`]}
      <p class="ui:text-destructive mt-1 text-xs">{$t('skill_exercises.validation.prompt')}</p>
    {/if}
  </div>

  {#if question.type === 'ESSAY'}
    <div>
      <p class="mb-1 text-xs font-medium">{$t('skill_exercises.admin.rubric')}</p>
      <Textarea bind:value={question.rubric} rows={3} placeholder={$t('skill_exercises.admin.rubric_placeholder')} />
      {#if errors[`${path}.rubric`]}
        <p class="ui:text-destructive mt-1 text-xs">{$t(errors[`${path}.rubric`])}</p>
      {/if}
    </div>
  {:else}
    <div class="space-y-2">
      <p class="ui:text-muted-foreground text-xs">
        {$t(question.type === 'SINGLE' ? 'skill_exercises.admin.mark_single' : 'skill_exercises.admin.mark_multiple')}
      </p>
      {#each question.options as option, optionIndex (option.id)}
        <div class="flex items-center gap-2">
          <Checkbox
            checked={question.correctOptionIds.includes(option.id)}
            onCheckedChange={(checked) => toggleCorrect(option.id, checked === true)}
            aria-label={$t('skill_exercises.admin.correct_option')}
          />
          <Input
            bind:value={question.options[optionIndex].text}
            class="h-8"
            placeholder={$t('skill_exercises.admin.option_placeholder', { number: optionIndex + 1 })}
          />
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={question.options.length <= 2}
            onclick={() => removeOption(option.id)}
            aria-label={$t('skill_exercises.admin.remove_option')}
          >
            <XIcon size={14} />
          </Button>
        </div>
      {/each}
      {#if question.options.length < MAX_OPTIONS}
        <Button variant="ghost" size="xs" onclick={addOption}>
          <PlusIcon size={13} />{$t('skill_exercises.admin.add_option')}
        </Button>
      {/if}
      {#if optionError}
        <p class="ui:text-destructive text-xs">{$t(optionError)}</p>
      {/if}
    </div>
  {/if}
</div>
