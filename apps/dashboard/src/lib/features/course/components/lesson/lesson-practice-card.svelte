<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import PhoneIcon from '@lucide/svelte/icons/phone';
  import CircleCheckIcon from '@lucide/svelte/icons/circle-check';

  import { t } from '$lib/utils/functions/translations';
  import { lessonPracticeApi } from '$features/course/api';
  import { CustomerAvatar, DifficultyIndicator } from '$features/practice/components';
  import { getPracticeCallHref } from '$features/practice/utils/return-to';

  interface Props {
    courseId: string;
    lessonId: string;
    isLearner: boolean;
  }

  let { courseId, lessonId, isLearner }: Props = $props();

  onMount(() => {
    void lessonPracticeApi.load(courseId, lessonId, isLearner);
  });

  const status = $derived(lessonPracticeApi.lessonId === lessonId ? lessonPracticeApi.status : null);
  const scenario = $derived(status?.scenario ?? null);
  const practiceHref = $derived(scenario ? getPracticeCallHref(scenario.id, page.url.pathname) : null);
</script>

<section
  class="ui:bg-card ui:shadow-card flex flex-col gap-4 rounded-xl border px-3 py-4 sm:px-5 sm:py-5 md:px-8"
  data-testid="lesson-practice-card"
>
  <div class="flex items-start justify-between gap-3">
    <div>
      <h2 class="text-base font-semibold">{$t('course.navItem.lessons.practice.heading')}</h2>
      <p class="ui:text-muted-foreground text-sm">{$t('course.navItem.lessons.practice.intro')}</p>
    </div>
    {#if isLearner && status}
      {#if status.isComplete}
        <Badge variant="success" class="shrink-0">
          <CircleCheckIcon class="size-3.5" />
          {$t('practice.status.passed')}
        </Badge>
      {:else}
        <Badge variant="secondary" class="shrink-0">{$t('practice.status.not_passed')}</Badge>
      {/if}
    {/if}
  </div>

  {#if !status}
    {#if lessonPracticeApi.error && !lessonPracticeApi.isLoading}
      <p class="ui:text-muted-foreground text-sm">{$t('course.navItem.lessons.practice.load_failed')}</p>
    {:else}
      <Skeleton class="h-28 w-full rounded-lg" />
    {/if}
  {:else if !scenario}
    <p class="ui:text-muted-foreground text-sm">{$t('course.navItem.lessons.practice.unavailable')}</p>
  {:else}
    <div class="flex items-start gap-3">
      <CustomerAvatar name={scenario.customerName} />
      <div class="min-w-0 flex-1">
        <p class="text-sm font-semibold">{scenario.title}</p>
        <p class="ui:text-muted-foreground text-xs">
          {$t('course.navItem.lessons.practice.customer', { name: scenario.customerName })}
        </p>
        {#if scenario.summary}
          <p class="mt-1.5 text-sm">{scenario.summary}</p>
        {/if}
        <DifficultyIndicator difficulty={scenario.difficulty} class="mt-2" />
      </div>
    </div>

    <dl class="grid grid-cols-3 gap-3 rounded-lg border px-3 py-2.5 text-sm">
      <div>
        <dt class="ui:text-muted-foreground text-xs">{$t('course.navItem.lessons.practice.required_score')}</dt>
        <dd class="font-semibold">{status.passScore ?? '–'}</dd>
      </div>
      {#if isLearner}
        <div>
          <dt class="ui:text-muted-foreground text-xs">{$t('course.navItem.lessons.practice.best_score')}</dt>
          <dd class="font-semibold">{status.bestScore ?? '–'}</dd>
        </div>
        <div>
          <dt class="ui:text-muted-foreground text-xs">{$t('course.navItem.lessons.practice.attempts')}</dt>
          <dd class="font-semibold">{status.attempts}</dd>
        </div>
      {/if}
    </dl>

    {#if isLearner && practiceHref}
      <div>
        <Button href={practiceHref} testId="lesson-practice-start">
          <PhoneIcon class="size-4" />
          {$t('course.navItem.lessons.practice.start')}
        </Button>
      </div>
    {/if}
  {/if}
</section>
