<script lang="ts">
  import { untrack } from 'svelte';
  import * as Dialog from '@cio/ui/base/dialog';
  import * as Field from '@cio/ui/base/field';
  import * as Select from '@cio/ui/base/select';
  import { Button } from '@cio/ui/base/button';
  import { InputField } from '@cio/ui/custom/input-field';
  import { TextareaField } from '@cio/ui/custom/textarea-field';
  import { SKILL_ICONS } from '@cio/utils/validation/skills';
  import SparklesIcon from '@lucide/svelte/icons/sparkles';

  import { t } from '$lib/utils/functions/translations';
  import { aiEnabled } from '$lib/utils/store/ai';
  import { skillsApi } from '../api/skills.svelte';
  import { SKILL_LEVEL_VALUES, skillLevelKey } from '../utils/skill-levels';
  import type { Skill, SkillCategory, SkillDraft } from '../utils/types';
  import SkillIcon from './skill-icon.svelte';

  interface Props {
    open: boolean;
    skill: Skill | null;
    categories: SkillCategory[];
  }

  const NO_CATEGORY = '__none__';

  let { open = $bindable(), skill, categories }: Props = $props();

  const draft = $state<SkillDraft>(
    untrack(() =>
      skill
        ? {
            name: skill.name,
            categoryId: skill.categoryId,
            icon: skill.icon,
            description: skill.description,
            levelDescriptors: [...skill.levelDescriptors, '', '', '', ''].slice(0, 4)
          }
        : { name: '', categoryId: null, icon: '', description: '', levelDescriptors: ['', '', '', ''] }
    )
  );
  let jobContext = $state('');

  const selectedCategory = $derived(categories.find((category) => category.id === draft.categoryId) ?? null);

  function selectCategory(value: string) {
    draft.categoryId = value === NO_CATEGORY ? null : value;
  }

  function handleOpenChange(nextOpen: boolean) {
    open = nextOpen;
    if (!nextOpen) skillsApi.resetErrors();
  }

  async function draftWithAi() {
    if (!draft.name.trim()) {
      skillsApi.errors = { name: 'skills.library.form.name_required_for_ai' };

      return;
    }

    const hasEmptyLevel = draft.levelDescriptors.some((descriptor) => !descriptor?.trim());
    if (!hasEmptyLevel && !window.confirm($t('skills.library.form.ai_draft_replace_confirm'))) return;

    const result = await skillsApi.draftSkill(
      { name: draft.name, categoryName: selectedCategory?.name ?? '', description: draft.description },
      jobContext
    );
    if (!result) return;

    draft.description = draft.description.trim() ? draft.description : result.description;
    draft.levelDescriptors = result.levelDescriptors
      .slice(0, 4)
      .map((suggested, index) => (hasEmptyLevel && draft.levelDescriptors[index]?.trim()) || suggested);
  }

  async function handleSubmit() {
    const saved = await skillsApi.saveSkill(skill?.id ?? null, draft);
    if (saved) handleOpenChange(false);
  }
</script>

<Dialog.Root {open} onOpenChange={handleOpenChange}>
  <Dialog.Content class="max-h-[92vh] w-[95%] max-w-2xl! overflow-y-auto">
    <Dialog.Header>
      <Dialog.Title>{$t(skill ? 'skills.library.form.edit_title' : 'skills.library.form.create_title')}</Dialog.Title>
      <Dialog.Description>{$t('skills.library.form.description')}</Dialog.Description>
    </Dialog.Header>

    <Field.Group class="min-w-0 py-2">
      <div class="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <InputField
          label={$t('skills.library.form.name')}
          placeholder={$t('skills.library.form.name_placeholder')}
          bind:value={draft.name}
          errorMessage={skillsApi.errors.name}
          isRequired
          testId="skill-name"
        />
        <Field.Field>
          <Field.Label>{$t('skills.library.form.category')}</Field.Label>
          <Select.Root type="single" value={draft.categoryId ?? NO_CATEGORY} onValueChange={selectCategory}>
            <Select.Trigger class="w-full" data-testid="skill-category">
              {selectedCategory?.name ?? $t('skills.library.no_category')}
            </Select.Trigger>
            <Select.Content>
              <Select.Item value={NO_CATEGORY}>{$t('skills.library.no_category')}</Select.Item>
              {#each categories as category (category.id)}
                <Select.Item value={category.id}>{category.name}</Select.Item>
              {/each}
            </Select.Content>
          </Select.Root>
          {#if !categories.length}
            <Field.Description>{$t('skills.categories.form_hint')}</Field.Description>
          {/if}
        </Field.Field>
      </div>
      <Field.Field>
        <Field.Label>{$t('skills.library.form.icon')}</Field.Label>
        <div class="flex flex-wrap gap-1.5" role="group" aria-label={$t('skills.library.form.icon')}>
          {#each SKILL_ICONS as icon (icon)}
            {@const isSelected = (draft.icon || 'target') === icon}
            <button
              type="button"
              class="rounded-lg p-0.5 transition {isSelected
                ? 'ui:ring-primary ring-2 ring-offset-1'
                : 'opacity-70 hover:opacity-100'}"
              aria-pressed={isSelected}
              aria-label={icon}
              onclick={() => (draft.icon = icon)}
            >
              <SkillIcon {icon} size={17} badge />
            </button>
          {/each}
        </div>
      </Field.Field>
      <TextareaField
        label={$t('skills.library.form.summary')}
        bind:value={draft.description}
        errorMessage={skillsApi.errors.description}
        rows={2}
      />

      <Field.Separator />

      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p class="text-sm font-medium">{$t('skills.library.form.levels')}</p>
          <p class="ui:text-muted-foreground text-xs">{$t('skills.library.form.levels_hint')}</p>
        </div>
        {#if $aiEnabled}
          <Button variant="outline" size="sm" loading={skillsApi.isDrafting} onclick={draftWithAi}>
            <SparklesIcon size={14} />
            {$t('skills.library.form.ai_draft')}
          </Button>
        {/if}
      </div>
      <InputField
        label={$t('skills.library.form.job_context')}
        placeholder={$t('skills.library.form.job_context_placeholder')}
        bind:value={jobContext}
      />
      {#each SKILL_LEVEL_VALUES as level, index (level)}
        <TextareaField
          label={`${level}. ${$t(skillLevelKey(level))}`}
          bind:value={draft.levelDescriptors[index]}
          rows={2}
          testId={`skill-level-${level}`}
        />
      {/each}
    </Field.Group>

    <Dialog.Footer>
      <Button variant="outline" onclick={() => handleOpenChange(false)}>{$t('skills.actions.cancel')}</Button>
      <Button loading={skillsApi.isSaving} onclick={handleSubmit} testId="skill-save">{$t('skills.actions.save')}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
