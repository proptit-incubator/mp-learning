<script lang="ts">
  import { Button } from '@cio/ui/base/button';
  import * as Page from '@cio/ui/base/page';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import { SKILL_RATING_SOURCES, SKILL_VERIFIED_SOURCES } from '@cio/utils/validation/skills';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
  import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
  import ClipboardListIcon from '@lucide/svelte/icons/clipboard-list';
  import HistoryIcon from '@lucide/svelte/icons/history';
  import PhoneCallIcon from '@lucide/svelte/icons/phone-call';
  import TargetIcon from '@lucide/svelte/icons/target';

  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { calDateDiff } from '$lib/utils/functions/date';
  import DifficultyIndicator from '$features/practice/components/difficulty-indicator.svelte';
  import { skillExercisesApi, type SkillDetail } from '../api/skill-exercises.svelte';
  import { skillLevelKey, skillSourceKey } from '../utils/skill-levels';
  import SkillIcon from '../components/skill-icon.svelte';
  import SkillLevelLadder from '../components/skill-level-ladder.svelte';
  import SkillLevelMeter from '../components/skill-level-meter.svelte';

  interface Props {
    skillId: string;
  }

  let { skillId }: Props = $props();

  const HISTORY_PREVIEW = 8;

  let detail = $state<SkillDetail | null>(null);
  let loaded = $state(false);
  let showAllHistory = $state(false);
  let loadedKey = '';

  $effect(() => {
    const organizationId = $currentOrg.id;
    const key = `${organizationId}:${skillId}`;
    if (!organizationId || key === loadedKey) return;

    loadedKey = key;
    void load();
  });

  async function load() {
    detail = await skillExercisesApi.getDetail(skillId);
    loaded = true;
  }

  const ratedSources = $derived(detail ? SKILL_RATING_SOURCES.filter((source) => detail!.bySource[source]) : []);
  const targetFrom = $derived(
    detail ? [detail.target.roleName, ...detail.target.pathNames].filter((name): name is string => Boolean(name)) : []
  );
  const isUnverified = $derived(
    detail !== null && detail.source !== null && !SKILL_VERIFIED_SOURCES.includes(detail.source)
  );
  const history = $derived(detail ? (showAllHistory ? detail.history : detail.history.slice(0, HISTORY_PREVIEW)) : []);
</script>

<svelte:head>
  <title>{detail?.skill.name ?? $t('skill_exercises.detail.title')} · MP Learning</title>
</svelte:head>

<Page.Root class="w-full">
  <Page.Body>
    {#snippet child()}
      <div class="space-y-6">
        <Button href="/lms/skills" variant="ghost" size="sm" class="-ml-2">
          <ChevronLeftIcon class="size-4" />{$t('skill_exercises.detail.back')}
        </Button>

        {#if !loaded}
          <Skeleton class="h-40 w-full rounded-2xl" />
          <Skeleton class="h-56 w-full rounded-2xl" />
        {:else if !detail}
          <Empty
            title={$t('skill_exercises.detail.unavailable_title')}
            description={$t('skill_exercises.detail.unavailable_description')}
            icon={TargetIcon}
          />
        {:else}
          <header class="ui:bg-card space-y-4 rounded-2xl border p-5" data-testid="skill-detail-header">
            <div class="flex flex-wrap items-start gap-4">
              <SkillIcon icon={detail.skill.icon} size={26} badge />
              <div class="min-w-0 flex-1">
                <p class="ui:text-muted-foreground text-xs font-medium tracking-wide uppercase">
                  {detail.skill.categoryName ?? $t('skills.library.no_category')}
                </p>
                <h1 class="text-xl font-semibold">{detail.skill.name}</h1>
                {#if detail.skill.description}
                  <p class="ui:text-muted-foreground mt-1 text-sm text-pretty">{detail.skill.description}</p>
                {/if}
              </div>
              <div class="flex flex-col items-end gap-1.5">
                <SkillLevelMeter level={detail.level} targetLevel={detail.target.targetLevel} />
                {#if detail.target.targetLevel}
                  <p class="ui:text-muted-foreground text-xs">
                    {$t('skill_exercises.detail.target', { level: $t(skillLevelKey(detail.target.targetLevel)) })}
                    {#if targetFrom.length}· {targetFrom.join(', ')}{/if}
                  </p>
                {:else}
                  <p class="ui:text-muted-foreground text-xs">{$t('skill_exercises.detail.no_target')}</p>
                {/if}
                {#if detail.source}
                  <p class="ui:text-muted-foreground text-xs">
                    {$t('skill_exercises.detail.level_from', { source: $t(skillSourceKey(detail.source)) })}
                  </p>
                {/if}
              </div>
            </div>
            {#if isUnverified}
              <p
                class="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
              >
                {$t('skill_exercises.detail.unverified_hint')}
              </p>
            {/if}
            <SkillLevelLadder
              level={detail.level}
              targetLevel={detail.target.targetLevel}
              descriptors={detail.skill.levelDescriptors}
              isProven={detail.isProven}
              isSelf
            />
          </header>

          <div class="grid gap-6 lg:grid-cols-2">
            <section class="space-y-3" data-testid="skill-detail-scenarios">
              <h2 class="flex items-center gap-2 text-base font-semibold">
                <PhoneCallIcon size={17} class="ui:text-primary" />{$t('skill_exercises.detail.scenarios')}
              </h2>
              {#if detail.scenarios.length}
                <ul class="ui:bg-card divide-y rounded-2xl border">
                  {#each detail.scenarios as scenario (scenario.id)}
                    <li class="flex flex-wrap items-center gap-3 px-4 py-3">
                      <div class="min-w-0 flex-1">
                        <p class="truncate text-sm font-medium">{scenario.title}</p>
                        <p class="ui:text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-3 text-xs">
                          <DifficultyIndicator difficulty={scenario.difficulty} />
                          {#if scenario.bestScore !== null}
                            <span>{$t('skill_exercises.detail.best_score', { score: scenario.bestScore })}</span>
                          {/if}
                        </p>
                      </div>
                      {#if scenario.passed}
                        <CircleCheckIcon
                          size={18}
                          class="text-emerald-600"
                          aria-label={$t('skill_exercises.detail.passed')}
                        />
                      {/if}
                      <Button href={`/lms/practice/${scenario.id}`} size="sm" variant="outline">
                        {$t(
                          scenario.attempts
                            ? 'skill_exercises.detail.practice_again'
                            : 'skill_exercises.detail.practice'
                        )}
                      </Button>
                    </li>
                  {/each}
                </ul>
              {:else}
                <p class="ui:text-muted-foreground text-sm">{$t('skill_exercises.detail.no_scenarios')}</p>
              {/if}
            </section>

            <section class="space-y-3" data-testid="skill-detail-exercises">
              <h2 class="flex items-center gap-2 text-base font-semibold">
                <ClipboardListIcon size={17} class="ui:text-primary" />{$t('skill_exercises.detail.exercises')}
              </h2>
              {#if detail.exercises.length}
                <ul class="ui:bg-card divide-y rounded-2xl border">
                  {#each detail.exercises as exercise (exercise.id)}
                    <li class="flex flex-wrap items-center gap-3 px-4 py-3">
                      <div class="min-w-0 flex-1">
                        <p class="truncate text-sm font-medium">{exercise.title}</p>
                        <p class="ui:text-muted-foreground mt-0.5 text-xs">
                          {$t(skillLevelKey(exercise.level))} · {$t('skill_exercises.question_count', {
                            count: exercise.questionCount
                          })}
                          {#if exercise.bestScore !== null}
                            · {$t('skill_exercises.detail.best_score', { score: exercise.bestScore })}
                          {/if}
                        </p>
                      </div>
                      {#if exercise.passed}
                        <CircleCheckIcon
                          size={18}
                          class="text-emerald-600"
                          aria-label={$t('skill_exercises.detail.passed')}
                        />
                      {/if}
                      <Button
                        href={`/lms/skills/library/${skillId}/exercises/${exercise.id}`}
                        size="sm"
                        variant="outline"
                      >
                        {$t(exercise.attempts ? 'skill_exercises.detail.review' : 'skill_exercises.detail.start')}
                      </Button>
                    </li>
                  {/each}
                </ul>
              {:else}
                <p class="ui:text-muted-foreground text-sm">{$t('skill_exercises.detail.no_exercises')}</p>
              {/if}
            </section>
          </div>

          <section class="space-y-3" data-testid="skill-detail-courses">
            <h2 class="flex items-center gap-2 text-base font-semibold">
              <BookOpenIcon size={17} class="ui:text-primary" />{$t('skill_exercises.detail.courses')}
            </h2>
            {#if detail.courses.length}
              <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {#each detail.courses as course (course.id)}
                  <li class="ui:bg-card flex flex-col gap-3 rounded-2xl border p-4">
                    <div class="flex items-start gap-3">
                      {#if course.logo}
                        <img src={course.logo} alt="" class="size-10 shrink-0 rounded-lg object-cover" />
                      {/if}
                      <div class="min-w-0">
                        <p class="line-clamp-2 text-sm font-medium">{course.title}</p>
                        <p class="ui:text-muted-foreground mt-0.5 text-xs">
                          {$t('skill_exercises.detail.course_level', { level: $t(skillLevelKey(course.level)) })}
                        </p>
                      </div>
                    </div>
                    <Button
                      href={course.isEnrolled ? `/courses/${course.id}/lessons?next=true` : `/lms/explore/${course.id}`}
                      size="sm"
                      variant={course.isEnrolled ? 'default' : 'outline'}
                      class="mt-auto self-start"
                    >
                      {$t(
                        course.isEnrolled
                          ? 'skill_exercises.detail.continue_course'
                          : 'skill_exercises.detail.view_course'
                      )}
                    </Button>
                  </li>
                {/each}
              </ul>
            {:else}
              <p class="ui:text-muted-foreground text-sm">{$t('skill_exercises.detail.no_courses')}</p>
            {/if}
          </section>

          <section class="space-y-3" data-testid="skill-detail-history">
            <h2 class="flex items-center gap-2 text-base font-semibold">
              <HistoryIcon size={17} class="ui:text-primary" />{$t('skill_exercises.detail.evidence')}
            </h2>
            {#if ratedSources.length}
              <ul class="flex flex-wrap gap-2">
                {#each ratedSources as source (source)}
                  {@const bySource = detail.bySource[source]!}
                  <li
                    class="rounded-full border px-3 py-1 text-xs {detail.source === source
                      ? 'ui:border-primary/50 ui:bg-primary/5 font-semibold'
                      : ''}"
                  >
                    {$t(skillSourceKey(source))} · {$t(skillLevelKey(bySource.level))} · {$t(
                      'skill_exercises.detail.source_count',
                      { count: bySource.count }
                    )}
                    {#if detail.source === source}· {$t('skills.profile.used')}{/if}
                  </li>
                {/each}
              </ul>
              {#if ratedSources.length > 1}
                <p class="ui:text-muted-foreground text-xs">{$t('skills.profile.source_rule')}</p>
              {/if}
            {/if}
            {#if detail.history.length === 0}
              <p class="ui:text-muted-foreground text-sm">{$t('skills.profile.no_history')}</p>
            {:else}
              <ul class="ui:bg-card divide-y rounded-2xl border">
                {#each history as item (item.id)}
                  <li class="px-4 py-3">
                    <p class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span class="ui:bg-muted rounded-md px-1.5 py-0.5 font-semibold"
                        >{$t(skillLevelKey(item.level))}</span
                      >
                      <span class="ui:text-muted-foreground">
                        {$t(skillSourceKey(item.source))}{item.ratedByName && item.source !== 'SELF'
                          ? ` · ${item.ratedByName}`
                          : ''}
                      </span>
                      <span class="ui:text-muted-foreground ml-auto">{calDateDiff(item.createdAt)}</span>
                    </p>
                    {#if item.scenarioTitle ?? item.courseTitle ?? item.exerciseTitle}
                      <p class="mt-1 truncate text-xs font-medium">
                        {item.scenarioTitle ?? item.courseTitle ?? item.exerciseTitle}
                      </p>
                    {/if}
                    {#if item.comment}
                      <p class="ui:text-muted-foreground mt-0.5 line-clamp-2 text-xs">{item.comment}</p>
                    {/if}
                  </li>
                {/each}
              </ul>
              {#if detail.history.length > HISTORY_PREVIEW}
                <Button variant="ghost" size="xs" onclick={() => (showAllHistory = !showAllHistory)}>
                  {showAllHistory
                    ? $t('skills.profile.history_less')
                    : $t('skills.profile.history_more', { count: detail.history.length - HISTORY_PREVIEW })}
                </Button>
              {/if}
            {/if}
          </section>
        {/if}
      </div>
    {/snippet}
  </Page.Body>
</Page.Root>
