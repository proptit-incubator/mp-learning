<script lang="ts">
  import { Badge } from '@cio/ui/base/badge';
  import { Progress } from '@cio/ui/base/progress';
  import CircleCheckBigIcon from '@lucide/svelte/icons/circle-check-big';
  import CircleDashedIcon from '@lucide/svelte/icons/circle-dashed';
  import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';

  import CourseCover from '$features/course/components/course-cover.svelte';
  import { getStudentCourseContinuePath } from '$features/course/utils/student-course-navigation';
  import { EnrollmentStateBadge } from '$features/enrollment';
  import SkillIcon from '$features/skills/components/skill-icon.svelte';
  import SkillLevelMeter from '$features/skills/components/skill-level-meter.svelte';
  import { JOURNEY_STATUS_KEY, JOURNEY_STATUS_TEXT } from '$features/skills/utils/role-journey-utils';
  import { t } from '$lib/utils/functions/translations';
  import type { MyOnboardingPathItem } from '../utils/types';

  interface Props {
    item: MyOnboardingPathItem;
    isNext?: boolean;
    class?: string;
  }

  let { item, isNext = false, class: className = '' }: Props = $props();

  const SKILLS_HREF = '/lms/skills';

  const href = $derived.by(() => {
    if (item.course) return item.course.state ? getStudentCourseContinuePath(item.course.id) : null;

    return SKILLS_HREF;
  });
</script>

{#snippet body()}
  <span class="mt-0.5 shrink-0">
    {#if item.isDone}
      <CircleCheckBigIcon size={18} class="custom text-emerald-600 dark:text-emerald-400" />
    {:else}
      <CircleDashedIcon size={18} class="ui:text-muted-foreground custom" />
    {/if}
  </span>

  {#if item.course}
    <CourseCover title={item.course.title} src={item.course.image} class="hidden h-10 w-16 shrink-0 rounded sm:block" />
  {:else if item.skill}
    <SkillIcon icon={item.skill.icon} badge size={16} />
  {/if}

  <span class="min-w-0 flex-1">
    <span class="flex flex-wrap items-center gap-2">
      <span class="font-medium {item.skill ? 'line-clamp-2' : ''}">{item.course?.title ?? item.skill?.name}</span>
      {#if !item.isRequired}
        <Badge variant="secondary">{$t('onboarding_paths.learner.optional')}</Badge>
      {/if}
      {#if isNext}
        <Badge variant="info">{$t('onboarding_paths.learner.next_badge')}</Badge>
      {/if}
    </span>

    {#if item.course}
      <span class="mt-1.5 flex flex-wrap items-center gap-2">
        {#if item.course.state}
          <Progress value={item.course.progressPercent} class="h-1.5 w-32" />
          <span class="ui:text-muted-foreground text-xs tabular-nums">{item.course.progressPercent}%</span>
          <EnrollmentStateBadge state={item.course.state} />
        {:else}
          <span class="ui:text-muted-foreground text-xs">{$t('onboarding_paths.learner.not_enrolled')}</span>
        {/if}
      </span>
    {:else if item.skill}
      <span class="mt-1.5 flex flex-wrap items-center gap-3">
        <SkillLevelMeter level={item.skill.level} targetLevel={item.skill.targetLevel} />
        {#if item.skill.status}
          <span class="text-xs {JOURNEY_STATUS_TEXT[item.skill.status]}">
            {$t(JOURNEY_STATUS_KEY[item.skill.status], {
              count: Math.max(0, item.skill.targetLevel - (item.skill.level ?? 0))
            })}
          </span>
        {/if}
      </span>
    {/if}
  </span>

  {#if href}
    <ChevronRightIcon size={16} class="ui:text-muted-foreground custom mt-1 shrink-0" />
  {/if}
{/snippet}

{#if href}
  <a
    {href}
    class="ui:hover:bg-muted/60 flex items-start gap-3 rounded-lg px-3 py-3 text-sm transition-colors {isNext
      ? 'ui:bg-primary/5 ui:ring-primary/30 ring-1'
      : ''} {className}"
  >
    {@render body()}
  </a>
{:else}
  <div class="flex items-start gap-3 rounded-lg px-3 py-3 text-sm {className}">
    {@render body()}
  </div>
{/if}
