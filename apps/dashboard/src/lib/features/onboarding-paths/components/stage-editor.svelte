<script lang="ts">
  import * as Select from '@cio/ui/base/select';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { Input } from '@cio/ui/base/input';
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
  import { moveEntry, stageKindKey } from '../utils/onboarding-path-utils';
  import type { OnboardingItemDraft, OnboardingPathCourseOption, OnboardingStageDraft } from '../utils/types';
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
</script>

<div class="space-y-4">
  <ol class="space-y-4">
    {#each stages as stage, stageIndex (stage.key)}
      <li class="ui:bg-card rounded-2xl border p-4 sm:p-5">
        <div class="flex items-start gap-3">
          <span
            class="ui:bg-primary/10 ui:text-primary flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
          >
            {stageIndex + 1}
          </span>
          <div class="min-w-0 flex-1 space-y-2">
            <Select.Root
              type="single"
              value={stage.kind}
              onValueChange={(value) => (stage.kind = value as TOnboardingPathStageKind)}
              {disabled}
            >
              <Select.Trigger class="w-full sm:w-72" aria-label={$t('onboarding_paths.structure.stage_kind')}>
                {$t(stageKindKey(stage.kind))}
              </Select.Trigger>
              <Select.Content>
                {#each ONBOARDING_PATH_STAGE_KINDS as kind (kind)}
                  <Select.Item value={kind}>{$t(stageKindKey(kind))}</Select.Item>
                {/each}
              </Select.Content>
            </Select.Root>
            <Input
              bind:value={stage.title}
              placeholder={$t(stageKindKey(stage.kind))}
              aria-label={$t('onboarding_paths.structure.stage_title')}
              maxlength={200}
              {disabled}
            />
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

        <div class="mt-4 sm:pl-11">
          {#if stage.items.length === 0}
            <p class="ui:text-muted-foreground rounded-md border border-dashed px-3 py-4 text-center text-sm">
              {$t('onboarding_paths.structure.stage_empty')}
            </p>
          {:else}
            <ul class="divide-y rounded-md border">
              {#each stage.items as item, itemIndex (item.key)}
                <li class="flex flex-wrap items-center gap-3 px-3 py-2">
                  <span class="flex min-w-0 flex-1 basis-56 items-center gap-2">
                    {#if item.kind === 'COURSE'}
                      <CourseCover title={item.title} src={item.image} class="h-8 w-12 shrink-0 rounded" />
                      <span class="min-w-0 truncate text-sm">{item.title}</span>
                    {:else}
                      <SkillIcon icon={item.icon} badge size={14} />
                      <span class="min-w-0 truncate text-sm">{item.name}</span>
                    {/if}
                    {#if !item.isAvailable}
                      <Badge variant="warning">
                        <TriangleAlertIcon />
                        {$t('onboarding_paths.structure.unavailable')}
                      </Badge>
                    {/if}
                  </span>

                  {#if item.kind === 'SKILL'}
                    <Select.Root
                      type="single"
                      value={String(item.targetLevel)}
                      onValueChange={(value) => (item.targetLevel = Number(value))}
                      {disabled}
                    >
                      <Select.Trigger class="w-48" aria-label={$t('onboarding_paths.structure.target_level')}>
                        {$t('onboarding_paths.structure.target_short', { level: $t(skillLevelKey(item.targetLevel)) })}
                      </Select.Trigger>
                      <Select.Content>
                        {#each SKILL_LEVEL_VALUES as level (level)}
                          <Select.Item value={String(level)}>{level}. {$t(skillLevelKey(level))}</Select.Item>
                        {/each}
                      </Select.Content>
                    </Select.Root>
                  {/if}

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
                      onclick={() => (stage.items = moveEntry(stage.items, itemIndex, -1))}
                    >
                      <ArrowUpIcon size={14} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={$t('onboarding_paths.structure.move_down')}
                      disabled={disabled || itemIndex === stage.items.length - 1}
                      onclick={() => (stage.items = moveEntry(stage.items, itemIndex, 1))}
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

          <div class="mt-3 flex flex-wrap gap-2">
            <CourseItemPicker
              {usedCourseIds}
              disabled={disabled || atItemLimit}
              onpick={(course) => addCourse(stage, course)}
            />
            <SkillItemPicker
              {skills}
              {usedSkillIds}
              disabled={disabled || atItemLimit}
              onpick={(skill) => addSkill(stage, skill)}
            />
          </div>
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
