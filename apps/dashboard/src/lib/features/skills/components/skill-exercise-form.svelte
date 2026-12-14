<script lang="ts">
  import { untrack } from 'svelte';
  import * as Field from '@cio/ui/base/field';
  import * as Select from '@cio/ui/base/select';
  import { Button } from '@cio/ui/base/button';
  import { Input } from '@cio/ui/base/input';
  import { InputField } from '@cio/ui/custom/input-field';
  import { TextareaField } from '@cio/ui/custom/textarea-field';
  import {
    SKILL_EXERCISE_DEFAULT_PASS_PERCENT,
    SKILL_EXERCISE_DRAFT_MAX_QUESTIONS,
    SKILL_EXERCISE_MAX_QUESTIONS,
    SKILL_EXERCISE_STATUSES,
    SKILL_LEARNING_LEVEL_CAP,
    type TSkillExerciseQuestionType,
    type TSkillExerciseStatus
  } from '@cio/utils/validation/skills';
  import PlusIcon from '@lucide/svelte/icons/plus';
  import SparklesIcon from '@lucide/svelte/icons/sparkles';

  import { t } from '$lib/utils/functions/translations';
  import { skillExercisesApi, type ManagedSkillExercise, type SkillExerciseDraft } from '../api/skill-exercises.svelte';
  import { SKILL_LEVEL_VALUES, skillLevelKey } from '../utils/skill-levels';
  import SkillExerciseQuestionEditor from './skill-exercise-question-editor.svelte';

  interface Props {
    skillId: string;
    exercise: ManagedSkillExercise | null;
    onclose: () => void;
  }

  let { skillId, exercise, onclose }: Props = $props();

  const draft = $state<SkillExerciseDraft>(
    untrack(() =>
      exercise
        ? {
            title: exercise.title,
            description: exercise.description,
            level: exercise.level,
            passPercent: exercise.passPercent,
            status: exercise.status,
            questions: $state.snapshot(exercise.questions)
          }
        : {
            title: '',
            description: '',
            level: 1,
            passPercent: SKILL_EXERCISE_DEFAULT_PASS_PERCENT,
            status: 'DRAFT',
            questions: []
          }
    )
  );
  let draftCount = $state(5);
  let draftFocus = $state('');

  const errors = $derived(skillExercisesApi.errors);

  function addQuestion(type: TSkillExerciseQuestionType) {
    const options = type === 'ESSAY' ? [] : [0, 1, 2].map(() => ({ id: crypto.randomUUID(), text: '' }));
    draft.questions.push({
      id: crypto.randomUUID(),
      type,
      prompt: '',
      points: 1,
      options,
      correctOptionIds: [],
      rubric: ''
    });
  }

  function removeQuestion(questionId: string) {
    draft.questions = draft.questions.filter((question) => question.id !== questionId);
  }

  async function draftWithAi() {
    const questions = await skillExercisesApi.draftQuestions(skillId, {
      level: draft.level,
      questionCount: draftCount,
      focus: draftFocus
    });
    if (!questions) return;

    draft.questions = [...draft.questions, ...questions].slice(0, SKILL_EXERCISE_MAX_QUESTIONS);
  }

  async function save() {
    const saved = await skillExercisesApi.saveExercise(skillId, exercise?.id ?? null, draft);
    if (saved) onclose();
  }
</script>

<div class="space-y-5" data-testid="skill-exercise-form">
  <Field.Group class="min-w-0">
    <InputField
      label={$t('skill_exercises.admin.title')}
      bind:value={draft.title}
      errorMessage={errors.title}
      isRequired
      testId="skill-exercise-title"
    />
    <TextareaField label={$t('skill_exercises.admin.description')} bind:value={draft.description} rows={2} />
    <div class="grid gap-4 sm:grid-cols-3">
      <Field.Field>
        <Field.Label>{$t('skill_exercises.admin.level')}</Field.Label>
        <Select.Root type="single" value={String(draft.level)} onValueChange={(value) => (draft.level = Number(value))}>
          <Select.Trigger class="w-full">{draft.level}. {$t(skillLevelKey(draft.level))}</Select.Trigger>
          <Select.Content>
            {#each SKILL_LEVEL_VALUES as level (level)}
              <Select.Item value={String(level)}>{level}. {$t(skillLevelKey(level))}</Select.Item>
            {/each}
          </Select.Content>
        </Select.Root>
        <Field.Description>
          {$t('skill_exercises.admin.level_hint', { level: $t(skillLevelKey(SKILL_LEARNING_LEVEL_CAP)) })}
        </Field.Description>
      </Field.Field>
      <Field.Field>
        <Field.Label>{$t('skill_exercises.admin.pass_percent')}</Field.Label>
        <Input type="number" min="0" max="100" bind:value={draft.passPercent} />
        {#if errors.passPercent}
          <Field.Error>{errors.passPercent}</Field.Error>
        {/if}
      </Field.Field>
      <Field.Field>
        <Field.Label>{$t('skill_exercises.admin.status')}</Field.Label>
        <Select.Root
          type="single"
          value={draft.status}
          onValueChange={(value) => (draft.status = value as TSkillExerciseStatus)}
        >
          <Select.Trigger class="w-full" data-testid="skill-exercise-status">
            {$t(`skill_exercises.statuses.${draft.status}`)}
          </Select.Trigger>
          <Select.Content>
            {#each SKILL_EXERCISE_STATUSES as status (status)}
              <Select.Item value={status}>{$t(`skill_exercises.statuses.${status}`)}</Select.Item>
            {/each}
          </Select.Content>
        </Select.Root>
      </Field.Field>
    </div>
  </Field.Group>

  <section class="ui:bg-muted/40 space-y-3 rounded-xl p-4">
    <div class="flex flex-wrap items-end gap-3">
      <div class="min-w-0 flex-1 basis-60">
        <InputField
          label={$t('skill_exercises.admin.ai_focus')}
          placeholder={$t('skill_exercises.admin.ai_focus_placeholder')}
          bind:value={draftFocus}
        />
      </div>
      <label class="flex flex-col gap-1 text-sm font-medium">
        {$t('skill_exercises.admin.ai_count')}
        <Input type="number" min="1" max={SKILL_EXERCISE_DRAFT_MAX_QUESTIONS} class="w-20" bind:value={draftCount} />
      </label>
      <Button variant="outline" loading={skillExercisesApi.isDrafting} onclick={draftWithAi}>
        <SparklesIcon size={14} />{$t('skill_exercises.admin.ai_draft')}
      </Button>
    </div>
    <p class="ui:text-muted-foreground text-xs">{$t('skill_exercises.admin.ai_hint')}</p>
  </section>

  <section class="space-y-3">
    <h3 class="text-sm font-semibold">
      {$t('skill_exercises.admin.questions', { count: draft.questions.length })}
    </h3>
    {#if errors.questions}
      <p class="ui:text-destructive text-xs">{$t(errors.questions)}</p>
    {/if}
    {#each draft.questions as question, index (question.id)}
      <SkillExerciseQuestionEditor
        bind:question={draft.questions[index]}
        {index}
        {errors}
        onremove={() => removeQuestion(question.id)}
      />
    {/each}
    {#if draft.questions.length < SKILL_EXERCISE_MAX_QUESTIONS}
      <div class="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onclick={() => addQuestion('SINGLE')}>
          <PlusIcon size={14} />{$t('skill_exercises.question_types.SINGLE')}
        </Button>
        <Button variant="outline" size="sm" onclick={() => addQuestion('MULTIPLE')}>
          <PlusIcon size={14} />{$t('skill_exercises.question_types.MULTIPLE')}
        </Button>
        <Button variant="outline" size="sm" onclick={() => addQuestion('ESSAY')}>
          <PlusIcon size={14} />{$t('skill_exercises.question_types.ESSAY')}
        </Button>
      </div>
    {/if}
  </section>

  <div class="flex justify-end gap-2">
    <Button variant="outline" onclick={onclose}>{$t('skill_exercises.admin.cancel')}</Button>
    <Button loading={skillExercisesApi.isSaving} onclick={save} testId="skill-exercise-save">
      {$t('skill_exercises.admin.save')}
    </Button>
  </div>
</div>
