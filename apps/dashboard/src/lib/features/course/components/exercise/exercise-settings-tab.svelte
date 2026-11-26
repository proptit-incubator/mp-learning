<script lang="ts">
  import { Switch } from '@cio/ui/base/switch';
  import { Label } from '@cio/ui/base/label';
  import { Button } from '@cio/ui/base/button';
  import { NumberField } from '@cio/ui/custom/number-field';
  import { questionnaire } from './store';
  import { exerciseApi } from '$features/course/api';
  import { courseApi } from '$features/course/api';
  import { t } from '$lib/utils/functions/translations';
  import { snackbar } from '$features/ui/snackbar/store';
  import * as Select from '@cio/ui/base/select';
  import { EXERCISE_ANSWER_VISIBILITIES } from '@cio/utils/validation/exercise';

  type Props = {
    exerciseId: string;
    onBeforeSave?: () => Promise<boolean> | boolean;
    totalSubmissions?: number;
  };

  let { exerciseId, onBeforeSave = () => true, totalSubmissions = 0 }: Props = $props();

  const fieldId = $props.id();
  const settingsKey = 'course.navItem.lessons.exercises.all_exercises';
  let saving = $state(false);
  const completionPolicy = $derived($questionnaire.completionPolicy ?? 'submitted');
  const passThreshold = $derived($questionnaire.passThreshold ?? 100);
  const attemptLimit = $derived($questionnaire.allowMultipleAttempts ? ($questionnaire.maxAttempts ?? null) : 1);
  const answerVisibility = $derived($questionnaire.answerVisibility ?? 'after_completion');
  const completionLabel = $derived($t(`${settingsKey}.settings_completion_policy`));
  const completionOption = $derived($t(`${settingsKey}.settings_completion_${completionPolicy}`));
  const answerLabel = $derived($t(`${settingsKey}.settings_answer_visibility`));
  const answerOption = $derived($t(`${settingsKey}.settings_answer_visibility_${answerVisibility}`));
  const answerSummary = $derived.by(() => {
    if (answerVisibility !== 'after_completion') return answerOption;

    if (attemptLimit === 1 || (attemptLimit === null && completionPolicy === 'submitted')) {
      return $t(`${settingsKey}.settings_answer_visibility_after_submit`);
    }

    if (completionPolicy === 'submitted') return $t(`${settingsKey}.settings_summary_answers_exhausted`);

    return attemptLimit === null
      ? $t(`${settingsKey}.settings_summary_answers_passed`)
      : $t(`${settingsKey}.settings_summary_answers_passed_or_exhausted`);
  });

  async function saveSettings() {
    if (!courseApi.course?.id) return;
    const canSave = await onBeforeSave();
    if (!canSave) return;

    saving = true;

    const allowMultipleAttempts = !!$questionnaire.allowMultipleAttempts;

    await exerciseApi.update(courseApi.course.id, exerciseId, {
      allowMultipleAttempts,
      maxAttempts: allowMultipleAttempts ? ($questionnaire.maxAttempts ?? null) : null,
      answerVisibility,
      shuffleAnswerChoices: $questionnaire.shuffleAnswerChoices ?? false,
      completionPolicy,
      passThreshold
    });
    saving = false;

    if (exerciseApi.success) {
      snackbar.success('snackbar.exercise.success');
    }
  }
</script>

<div class="max-w-xl space-y-6">
  <div class="flex items-center justify-between gap-4 rounded-lg border border-neutral-200 p-4 dark:border-neutral-700">
    <div class="space-y-1">
      <Label for="allow-multiple" class="text-sm font-medium dark:text-gray-100">
        {$t('course.navItem.lessons.exercises.all_exercises.settings_allow_multiple')}
      </Label>
      <p class="ui:text-muted-foreground text-sm">
        {$t('course.navItem.lessons.exercises.all_exercises.settings_allow_multiple_helper')}
      </p>
    </div>
    <Switch
      id="allow-multiple"
      checked={!!$questionnaire.allowMultipleAttempts}
      onCheckedChange={(checked) => {
        questionnaire.update((q) => ({ ...q, allowMultipleAttempts: checked }));
      }}
    />
  </div>

  {#if $questionnaire.allowMultipleAttempts}
    <div class="rounded-lg border border-neutral-200 p-4 dark:border-neutral-700">
      <NumberField
        integer
        allowEmpty
        min={1}
        max={100}
        label={$t('course.navItem.lessons.exercises.all_exercises.settings_max_attempts')}
        placeholder={$t('course.navItem.lessons.exercises.all_exercises.settings_max_attempts_unlimited')}
        helperMessage={$t('course.navItem.lessons.exercises.all_exercises.settings_max_attempts_helper')}
        value={$questionnaire.maxAttempts ?? null}
        onValueChange={(next) => {
          questionnaire.update((state) => ({ ...state, maxAttempts: next }));
        }}
      />
    </div>
  {/if}

  <div class="rounded-lg border border-neutral-200 p-4 dark:border-neutral-700">
    <Label for={`${fieldId}-answers`} class="mb-2 block text-sm font-medium dark:text-gray-100">
      {answerLabel}
    </Label>
    <Select.Root
      type="single"
      value={answerVisibility}
      onValueChange={(value) => {
        const visibility = EXERCISE_ANSWER_VISIBILITIES.find((option) => option === value);
        if (visibility) questionnaire.update((state) => ({ ...state, answerVisibility: visibility }));
      }}
    >
      <Select.Trigger id={`${fieldId}-answers`} aria-label={`${answerLabel}, ${answerOption}`} class="w-full">
        {answerOption}
      </Select.Trigger>
      <Select.Content>
        {#each EXERCISE_ANSWER_VISIBILITIES as visibility (visibility)}
          <Select.Item value={visibility}>
            {$t(`course.navItem.lessons.exercises.all_exercises.settings_answer_visibility_${visibility}`)}
          </Select.Item>
        {/each}
      </Select.Content>
    </Select.Root>
    <p class="ui:text-muted-foreground mt-2 text-sm">
      {$t('course.navItem.lessons.exercises.all_exercises.settings_answer_visibility_helper')}
    </p>
  </div>

  <div class="flex items-center justify-between gap-4 rounded-lg border border-neutral-200 p-4 dark:border-neutral-700">
    <div class="space-y-1">
      <Label for={`${fieldId}-shuffle-choices`} class="text-sm font-medium dark:text-gray-100">
        {$t(`${settingsKey}.settings_shuffle_answer_choices`)}
      </Label>
      <p class="ui:text-muted-foreground text-sm">
        {$t(`${settingsKey}.settings_shuffle_answer_choices_helper`)}
      </p>
    </div>
    <Switch
      id={`${fieldId}-shuffle-choices`}
      checked={$questionnaire.shuffleAnswerChoices ?? false}
      onCheckedChange={(checked) => {
        questionnaire.update((state) => ({ ...state, shuffleAnswerChoices: checked }));
      }}
    />
  </div>

  <div class="rounded-lg border border-neutral-200 p-4 dark:border-neutral-700">
    <Label for={`${fieldId}-completion`} class="mb-2 block text-sm font-medium dark:text-gray-100">
      {completionLabel}
    </Label>
    <Select.Root
      type="single"
      value={completionPolicy}
      onValueChange={(value) => {
        if (value === 'submitted' || value === 'passed') {
          questionnaire.update((state) => ({ ...state, completionPolicy: value }));
        }
      }}
    >
      <Select.Trigger
        id={`${fieldId}-completion`}
        aria-label={`${completionLabel}, ${completionOption}`}
        class="w-full"
      >
        {completionOption}
      </Select.Trigger>
      <Select.Content>
        <Select.Item value="submitted">
          {$t('course.navItem.lessons.exercises.all_exercises.settings_completion_submitted')}
        </Select.Item>
        <Select.Item value="passed">
          {$t('course.navItem.lessons.exercises.all_exercises.settings_completion_passed')}
        </Select.Item>
      </Select.Content>
    </Select.Root>

    {#if completionPolicy === 'passed'}
      <div class="mt-4 space-y-3">
        <div class="space-y-2 text-sm">
          <p class="ui:text-muted-foreground">
            {$t('course.navItem.lessons.exercises.all_exercises.settings_completion_passed_helper')}
          </p>
          <p class="text-amber-700 dark:text-amber-300">
            {$t('course.navItem.lessons.exercises.all_exercises.settings_manual_grading_warning')}
          </p>
          {#if !$questionnaire.allowMultipleAttempts}
            <p class="text-amber-700 dark:text-amber-300">
              {$t('course.navItem.lessons.exercises.all_exercises.settings_single_attempt_warning')}
            </p>
          {/if}
          {#if totalSubmissions > 0}
            <p class="text-amber-700 dark:text-amber-300">
              {$t('course.navItem.lessons.exercises.all_exercises.settings_existing_submissions_warning')}
            </p>
          {/if}
        </div>
        <NumberField
          integer
          min={0}
          max={100}
          label={$t('course.navItem.lessons.exercises.all_exercises.settings_pass_threshold')}
          value={passThreshold}
          onValueChange={(next) => {
            questionnaire.update((state) => ({ ...state, passThreshold: next ?? 100 }));
          }}
        />
      </div>
    {/if}
  </div>

  <div class="ui:border-border ui:bg-muted/40 min-w-0 space-y-3 rounded-lg border p-4 text-sm">
    <h3 class="font-semibold">{$t(`${settingsKey}.settings_summary_title`)}</h3>
    <dl class="grid gap-3 sm:grid-cols-3">
      <div class="min-w-0">
        <dt class="ui:text-muted-foreground">{completionLabel}</dt>
        <dd class="mt-0.5 font-medium">
          {completionPolicy === 'passed'
            ? $t(`${settingsKey}.settings_summary_passed`, { percent: passThreshold })
            : $t(`${settingsKey}.settings_summary_submitted`)}
        </dd>
      </div>
      <div class="min-w-0">
        <dt class="ui:text-muted-foreground">{$t(`${settingsKey}.settings_summary_attempts`)}</dt>
        <dd class="mt-0.5 font-medium">
          {#if attemptLimit === null}
            {$t(`${settingsKey}.settings_max_attempts_unlimited`)}
          {:else if attemptLimit === 1}
            {$t(`${settingsKey}.settings_summary_one_attempt`)}
          {:else}
            {$t(`${settingsKey}.settings_summary_limited_attempts`, { count: attemptLimit })}
          {/if}
        </dd>
      </div>
      <div class="min-w-0">
        <dt class="ui:text-muted-foreground">{answerLabel}</dt>
        <dd class="mt-0.5 font-medium">{answerSummary}</dd>
      </div>
    </dl>
    {#if completionPolicy === 'passed'}
      <p class="ui:text-muted-foreground">{$t(`${settingsKey}.settings_summary_rounding`)}</p>
    {/if}
  </div>

  <Button onclick={saveSettings} loading={saving} disabled={!courseApi.course?.id}>
    {$t('course.navItem.lessons.exercises.all_exercises.settings_save')}
  </Button>
</div>
