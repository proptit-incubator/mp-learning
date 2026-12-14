<script lang="ts">
  import { Button } from '@cio/ui/base/button';
  import * as Page from '@cio/ui/base/page';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import { capLearningLevel } from '@cio/utils/functions/skill-level';
  import type { TSkillExerciseAnswers } from '@cio/utils/validation/skills';
  import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
  import ClipboardListIcon from '@lucide/svelte/icons/clipboard-list';
  import RotateCcwIcon from '@lucide/svelte/icons/rotate-ccw';

  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import {
    skillExercisesApi,
    type MySkillExerciseAttempts,
    type SkillExerciseAttempt
  } from '../api/skill-exercises.svelte';
  import { skillLevelKey } from '../utils/skill-levels';
  import SkillExerciseQuestionView from '../components/skill-exercise-question-view.svelte';
  import SkillIcon from '../components/skill-icon.svelte';

  interface Props {
    skillId: string;
    exerciseId: string;
  }

  let { skillId, exerciseId }: Props = $props();

  let data = $state<MySkillExerciseAttempts | null>(null);
  let loaded = $state(false);
  let answers = $state<TSkillExerciseAnswers>({});
  let shownAttempt = $state<SkillExerciseAttempt | null>(null);
  let loadedKey = '';

  $effect(() => {
    const organizationId = $currentOrg.id;
    const key = `${organizationId}:${exerciseId}`;
    if (!organizationId || key === loadedKey) return;

    loadedKey = key;
    void load();
  });

  async function load() {
    data = await skillExercisesApi.getMyAttempts(exerciseId);
    shownAttempt = data?.attempts[0] ?? null;
    answers = shownAttempt ? { ...shownAttempt.answers } : {};
    loaded = true;
  }

  function retry() {
    shownAttempt = null;
    answers = {};
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function submit() {
    const attempt = await skillExercisesApi.submit(exerciseId, $state.snapshot(answers));
    if (!attempt || !data) return;

    data.attempts = [attempt, ...data.attempts];
    shownAttempt = attempt;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const exercise = $derived(data?.exercise ?? null);
  const answeredCount = $derived(
    exercise
      ? exercise.questions.filter((question) => {
          const answer = answers[question.id];

          return Array.isArray(answer) ? answer.length > 0 : Boolean(answer?.trim());
        }).length
      : 0
  );
  const gradedScores = $derived(
    data?.attempts.flatMap((attempt) => (attempt.score === null ? [] : [attempt.score])) ?? []
  );
  const bestScore = $derived(gradedScores.length ? Math.max(...gradedScores) : null);
  const earnedLevel = $derived(exercise ? capLearningLevel(exercise.level) : 1);
</script>

<svelte:head>
  <title>{exercise?.title ?? $t('skill_exercises.attempt.title')} · MP Learning</title>
</svelte:head>

<Page.Root class="w-full">
  <Page.Body>
    {#snippet child()}
      <div class="mx-auto max-w-3xl space-y-5">
        <Button href={`/lms/skills/library/${skillId}`} variant="ghost" size="sm" class="-ml-2">
          <ChevronLeftIcon class="size-4" />{data?.skill.name ?? $t('skill_exercises.attempt.back')}
        </Button>

        {#if !loaded}
          <Skeleton class="h-32 w-full rounded-2xl" />
          <Skeleton class="h-64 w-full rounded-2xl" />
        {:else if !data || !exercise}
          <Empty
            title={$t('skill_exercises.attempt.unavailable_title')}
            description={$t('skill_exercises.attempt.unavailable_description')}
            icon={ClipboardListIcon}
          />
        {:else}
          <header class="ui:bg-card space-y-3 rounded-2xl border p-5">
            <div class="flex items-center gap-3">
              <SkillIcon icon={data.skill.icon} badge />
              <div class="min-w-0">
                <h1 class="text-lg font-semibold">{exercise.title}</h1>
                <p class="ui:text-muted-foreground text-xs">
                  {$t(skillLevelKey(exercise.level))} · {$t('skill_exercises.question_count', {
                    count: exercise.questions.length
                  })} · {$t('skill_exercises.pass_at', { percent: exercise.passPercent })}
                </p>
              </div>
            </div>
            {#if exercise.description}
              <p class="text-sm whitespace-pre-line">{exercise.description}</p>
            {/if}
            {#if bestScore !== null}
              <p class="ui:text-muted-foreground text-xs">
                {$t('skill_exercises.attempt.history', { count: data.attempts.length, best: bestScore })}
              </p>
            {/if}
          </header>

          {#if shownAttempt}
            <section
              class="rounded-2xl border p-5 {shownAttempt.passed
                ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30'
                : 'ui:bg-card'}"
              data-testid="skill-exercise-result"
              aria-live="polite"
            >
              {#if shownAttempt.status === 'FAILED'}
                <p class="font-semibold">{$t('skill_exercises.attempt.grading_failed')}</p>
                <p class="ui:text-muted-foreground mt-1 text-sm">{$t('skill_exercises.attempt.grading_failed_hint')}</p>
              {:else}
                <p class="text-3xl font-bold tabular-nums">{shownAttempt.score ?? 0}%</p>
                <p class="mt-1 font-semibold">
                  {$t(shownAttempt.passed ? 'skill_exercises.attempt.passed' : 'skill_exercises.attempt.not_passed', {
                    percent: exercise.passPercent
                  })}
                </p>
                {#if shownAttempt.passed}
                  <p class="ui:text-muted-foreground mt-1 text-sm">
                    {$t('skill_exercises.attempt.level_recorded', { level: $t(skillLevelKey(earnedLevel)) })}
                  </p>
                {/if}
              {/if}
              <Button class="mt-4" variant="outline" onclick={retry} testId="skill-exercise-retry">
                <RotateCcwIcon size={14} />{$t('skill_exercises.attempt.retry')}
              </Button>
            </section>
          {/if}

          <div class="space-y-3">
            {#each exercise.questions as question, index (question.id)}
              <SkillExerciseQuestionView
                {question}
                {index}
                bind:answer={answers[question.id]}
                feedback={shownAttempt?.feedback[question.id] ?? null}
                readonly={shownAttempt !== null}
              />
            {/each}
          </div>

          {#if !shownAttempt}
            <div class="flex flex-wrap items-center justify-end gap-3">
              <span class="ui:text-muted-foreground text-sm">
                {$t('skill_exercises.attempt.answered', { count: answeredCount, total: exercise.questions.length })}
              </span>
              <Button loading={skillExercisesApi.isSubmitting} onclick={submit} testId="skill-exercise-submit">
                {$t('skill_exercises.attempt.submit')}
              </Button>
            </div>
            {#if skillExercisesApi.isSubmitting && exercise.questions.some((question) => question.type === 'ESSAY')}
              <p class="ui:text-muted-foreground text-right text-xs">{$t('skill_exercises.attempt.grading')}</p>
            {/if}
          {/if}
        {/if}
      </div>
    {/snippet}
  </Page.Body>
</Page.Root>
