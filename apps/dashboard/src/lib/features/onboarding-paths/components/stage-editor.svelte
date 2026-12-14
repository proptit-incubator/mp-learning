<script lang="ts">
  import * as Select from '@cio/ui/base/select';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { Switch } from '@cio/ui/base/switch';
  import { Textarea } from '@cio/ui/base/textarea';
  import {
    ONBOARDING_PATH_MAX_ITEMS,
    ONBOARDING_PATH_MAX_STAGES,
    ONBOARDING_PATH_STAGE_KINDS,
    type TOnboardingPathStageKind
  } from '@cio/utils/validation/onboarding-path';
  import ArrowDownIcon from '@lucide/svelte/icons/arrow-down';
  import ArrowUpIcon from '@lucide/svelte/icons/arrow-up';
  import PlusIcon from '@lucide/svelte/icons/plus';
  import Trash2Icon from '@lucide/svelte/icons/trash-2';
  import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
  import XIcon from '@lucide/svelte/icons/x';

  import CourseCover from '$features/course/components/course-cover.svelte';
  import SkillIcon from '$features/skills/components/skill-icon.svelte';
  import { SKILL_LEVEL_VALUES, skillLevelKey } from '$features/skills/utils/skill-levels';
  import type { Skill } from '$features/skills/utils/types';
  import { t } from '$lib/utils/functions/translations';
  import { cn } from '@cio/ui/tools';
  import { moveEntry, STAGE_KIND_TONE, stageKindKey } from '../utils/onboarding-path-utils';
  import type {
    OnboardingCourseItemDraft,
    OnboardingItemDraft,
    OnboardingPathCourseOption,
    OnboardingSkillItemDraft,
    OnboardingStageDraft
  } from '../utils/types';
  import CourseItemPicker from './course-item-picker.svelte';
  import SkillItemPicker from './skill-item-picker.svelte';

  interface Props {
    stages: OnboardingStageDraft[];
    skills: Skill[];
    disabled?: boolean;
  }

  let { stages = $bindable(), skills, disabled = false }: Props = $props();

  const DEFAULT_TARGET_LEVEL = 3;

  const itemCount = $derived(stages.reduce((total, stage) => total + stage.items.length, 0));
  const atItemLimit = $derived(itemCount >= ONBOARDING_PATH_MAX_ITEMS);
  const usedCourseIds = $derived(
    new Set(stages.flatMap((stage) => stage.items.flatMap((item) => (item.kind === 'COURSE' ? [item.courseId] : []))))
  );
  const usedSkillIds = $derived(
    new Set(stages.flatMap((stage) => stage.items.flatMap((item) => (item.kind === 'SKILL' ? [item.skillId] : []))))
  );

  function addStage() {
    stages = [...stages, { key: crypto.randomUUID(), kind: 'PROJECT', title: '', description: '', items: [] }];
  }

  function changeStageKind(stage: OnboardingStageDraft, kind: TOnboardingPathStageKind) {
    stage.kind = kind;
    stage.title = '';
  }

  function removeStage(index: number) {
    stages = stages.filter((_, stageIndex) => stageIndex !== index);
  }

  function addCourse(stage: OnboardingStageDraft, course: OnboardingPathCourseOption) {
    const item: OnboardingItemDraft = {
      key: crypto.randomUUID(),
      kind: 'COURSE',
      courseId: course.id,
      title: course.title,
      image: course.bannerImage,
      isAvailable: true,
      isRequired: true
    };
    stage.items = [...stage.items, item];
  }

  function addSkill(stage: OnboardingStageDraft, skill: Skill) {
    const item: OnboardingItemDraft = {
      key: crypto.randomUUID(),
      kind: 'SKILL',
      skillId: skill.id,
      name: skill.name,
      icon: skill.icon,
      targetLevel: DEFAULT_TARGET_LEVEL,
      isAvailable: true,
      isRequired: true
    };
    stage.items = [...stage.items, item];
  }

  function removeItem(stage: OnboardingStageDraft, key: string) {
    stage.items = stage.items.filter((item) => item.key !== key);
  }

  function courseItems(stage: OnboardingStageDraft): OnboardingCourseItemDraft[] {
    return stage.items.filter((item): item is OnboardingCourseItemDraft => item.kind === 'COURSE');
  }

  function skillItems(stage: OnboardingStageDraft): OnboardingSkillItemDraft[] {
    return stage.items.filter((item): item is OnboardingSkillItemDraft => item.kind === 'SKILL');
  }

  /** Moves a course among the stage's courses; the stage keeps its courses ahead of its skills. */
  function moveCourse(stage: OnboardingStageDraft, index: number, offset: number) {
    stage.items = [...moveEntry(courseItems(stage), index, offset), ...skillItems(stage)];
  }
</script>

<div class="space-y-4">
  <ol class="space-y-4">
    {#each stages as stage, stageIndex (stage.key)}
      {@const courses = courseItems(stage)}
      {@const stageSkills = skillItems(stage)}
      {@const tone = STAGE_KIND_TONE[stage.kind]}
      <li class={cn('ui:bg-card rounded-2xl border border-l-4 p-4 sm:p-5', tone.edge)} data-stage-kind={stage.kind}>
        <div class="flex items-start gap-3">
          <span
            class={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
              tone.bubble
            )}
          >
            {stageIndex + 1}
          </span>
          <div class="min-w-0 flex-1 space-y-2">
            <Select.Root
              type="single"
              value={stage.kind}
              onValueChange={(value) => changeStageKind(stage, value as TOnboardingPathStageKind)}
              {disabled}
            >
              <Select.Trigger
                class={cn('w-full font-medium sm:w-80', tone.trigger)}
                aria-label={$t('onboarding_paths.structure.stage_kind')}
              >
                {$t(stageKindKey(stage.kind))}
              </Select.Trigger>
              <Select.Content>
                {#each ONBOARDING_PATH_STAGE_KINDS as kind (kind)}
                  <Select.Item value={kind}>
                    <span class={cn('size-2.5 rounded-full', STAGE_KIND_TONE[kind].dot)}></span>
                    {$t(stageKindKey(kind))}
                  </Select.Item>
                {/each}
              </Select.Content>
            </Select.Root>
            {#if stage.title.trim()}
              <p class="ui:text-muted-foreground text-xs">
                {$t('onboarding_paths.structure.custom_title', { title: stage.title })}
              </p>
            {/if}
            <Textarea
              bind:value={stage.description}
              placeholder={$t('onboarding_paths.structure.stage_description')}
              aria-label={$t('onboarding_paths.structure.stage_description')}
              rows={2}
              maxlength={2000}
              {disabled}
            />
          </div>
          <div class="flex shrink-0 gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={$t('onboarding_paths.structure.move_up')}
              disabled={disabled || stageIndex === 0}
              onclick={() => (stages = moveEntry(stages, stageIndex, -1))}
            >
              <ArrowUpIcon size={14} />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={$t('onboarding_paths.structure.move_down')}
              disabled={disabled || stageIndex === stages.length - 1}
              onclick={() => (stages = moveEntry(stages, stageIndex, 1))}
            >
              <ArrowDownIcon size={14} />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={$t('onboarding_paths.structure.remove_stage')}
              {disabled}
              onclick={() => removeStage(stageIndex)}
            >
              <Trash2Icon size={14} />
            </Button>
          </div>
        </div>

        <div class="@container mt-4 space-y-5 sm:pl-11">
          <section class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <h4 class="text-sm font-medium">
                {$t('onboarding_paths.structure.courses_heading')}
                <span class="ui:text-muted-foreground font-normal tabular-nums">· {courses.length}</span>
              </h4>
              <CourseItemPicker
                {usedCourseIds}
                disabled={disabled || atItemLimit}
                onpick={(course) => addCourse(stage, course)}
              />
            </div>
            {#if courses.length === 0}
              <p class="ui:text-muted-foreground rounded-md border border-dashed px-3 py-3 text-center text-sm">
                {$t('onboarding_paths.structure.courses_empty')}
              </p>
            {:else}
              <ul class="divide-y rounded-md border">
                {#each courses as item, itemIndex (item.key)}
                  <li class="flex flex-wrap items-center gap-3 px-3 py-2">
                    <span class="flex min-w-0 flex-1 basis-56 items-center gap-2">
                      <CourseCover title={item.title} src={item.image} class="h-8 w-12 shrink-0 rounded" />
                      <span class="min-w-0 truncate text-sm" title={item.title}>{item.title}</span>
                      {#if !item.isAvailable}
                        <Badge variant="warning">
                          <TriangleAlertIcon />
                          {$t('onboarding_paths.structure.unavailable')}
                        </Badge>
                      {/if}
                    </span>

                    <label class="flex items-center gap-2 text-xs">
                      <Switch bind:checked={item.isRequired} {disabled} />
                      {$t('onboarding_paths.structure.required')}
                    </label>

                    <span class="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={$t('onboarding_paths.structure.move_up')}
                        disabled={disabled || itemIndex === 0}
                        onclick={() => moveCourse(stage, itemIndex, -1)}
                      >
                        <ArrowUpIcon size={14} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={$t('onboarding_paths.structure.move_down')}
                        disabled={disabled || itemIndex === courses.length - 1}
                        onclick={() => moveCourse(stage, itemIndex, 1)}
                      >
                        <ArrowDownIcon size={14} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={$t('onboarding_paths.structure.remove_item')}
                        {disabled}
                        onclick={() => removeItem(stage, item.key)}
                      >
                        <XIcon size={14} />
                      </Button>
                    </span>
                  </li>
                {/each}
              </ul>
            {/if}
          </section>

          <section class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <h4 class="text-sm font-medium">
                {$t('onboarding_paths.structure.skills_heading')}
                <span class="ui:text-muted-foreground font-normal tabular-nums">· {stageSkills.length}</span>
              </h4>
              <SkillItemPicker
                {skills}
                {usedSkillIds}
                disabled={disabled || atItemLimit}
                onpick={(skill) => addSkill(stage, skill)}
              />
            </div>
            {#if stageSkills.length === 0}
              <p class="ui:text-muted-foreground rounded-md border border-dashed px-3 py-3 text-center text-sm">
                {$t('onboarding_paths.structure.skills_empty')}
              </p>
            {:else}
              <ul class="grid gap-2 @xl:grid-cols-2">
                {#each stageSkills as item (item.key)}
                  <li class="ui:bg-muted/40 flex min-w-0 flex-col gap-2 rounded-lg px-3 py-2.5">
                    <div class="flex items-start gap-2">
                      <SkillIcon icon={item.icon} badge size={14} />
                      <span class="line-clamp-2 min-w-0 flex-1 pt-0.5 text-sm leading-snug" title={item.name}>
                        {item.name}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        class="-mt-1 -mr-1 shrink-0"
                        aria-label={$t('onboarding_paths.structure.remove_item')}
                        {disabled}
                        onclick={() => removeItem(stage, item.key)}
                      >
                        <XIcon size={14} />
                      </Button>
                    </div>
                    {#if !item.isAvailable}
                      <Badge variant="warning" class="self-start">
                        <TriangleAlertIcon />
                        {$t('onboarding_paths.structure.unavailable')}
                      </Badge>
                    {/if}
                    <div class="flex items-center gap-3">
                      <Select.Root
                        type="single"
                        value={String(item.targetLevel)}
                        onValueChange={(value) => (item.targetLevel = Number(value))}
                        {disabled}
                      >
                        <Select.Trigger
                          size="sm"
                          class="min-w-0 flex-1"
                          aria-label={$t('onboarding_paths.structure.target_level')}
                        >
                          {item.targetLevel}. {$t(skillLevelKey(item.targetLevel))}
                        </Select.Trigger>
                        <Select.Content>
                          {#each SKILL_LEVEL_VALUES as level (level)}
                            <Select.Item value={String(level)}>{level}. {$t(skillLevelKey(level))}</Select.Item>
                          {/each}
                        </Select.Content>
                      </Select.Root>
                      <label class="flex shrink-0 items-center gap-2 text-xs">
                        <Switch bind:checked={item.isRequired} {disabled} />
                        {$t('onboarding_paths.structure.required')}
                      </label>
                    </div>
                  </li>
                {/each}
              </ul>
            {/if}
          </section>
        </div>
      </li>
    {/each}
  </ol>

  <Button variant="outline" onclick={addStage} disabled={disabled || stages.length >= ONBOARDING_PATH_MAX_STAGES}>
    <PlusIcon size={14} />
    {$t('onboarding_paths.structure.add_stage')}
  </Button>
  {#if atItemLimit}
    <p class="ui:text-muted-foreground text-xs">
      {$t('onboarding_paths.structure.item_limit', { max: ONBOARDING_PATH_MAX_ITEMS })}
    </p>
  {/if}
</div>
