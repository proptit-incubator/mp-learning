<script lang="ts">
  import { untrack } from 'svelte';
  import * as Dialog from '@cio/ui/base/dialog';
  import * as Field from '@cio/ui/base/field';
  import * as Select from '@cio/ui/base/select';
  import { Button } from '@cio/ui/base/button';
  import { InputField } from '@cio/ui/custom/input-field';
  import { TextareaField } from '@cio/ui/custom/textarea-field';
  import { FieldDraft } from '@cio/ui/hooks/field-draft.svelte';
  import { SKILL_ICONS } from '@cio/utils/validation/skills';
  import SparklesIcon from '@lucide/svelte/icons/sparkles';

  import { t } from '$lib/utils/functions/translations';
  import { skillsApi } from '../api/skills.svelte';
  import { SKILL_LEVEL_VALUES, skillLevelKey } from '../utils/skill-levels';
  import type { Skill, SkillDraft } from '../utils/types';
  import SkillIcon from './skill-icon.svelte';

  interface Props {
    open: boolean;
    skill: Skill | null;
    /** Categories already used in the library, offered next to the starter ones. */
    categories: string[];
  }

  const STARTER_CATEGORY_KEYS = ['communication', 'sales', 'handling', 'product', 'process', 'systems'] as const;
  const NEW_CATEGORY = '__new__';
  const NO_CATEGORY = '__none__';

  let { open = $bindable(), skill, categories }: Props = $props();

  const draft = $state<SkillDraft>(
    untrack(() =>
      skill
        ? {
            name: skill.name,
            category: skill.category,
            icon: skill.icon,
            description: skill.description,
            aliases: skill.aliases ?? [],
            levelDescriptors: [...skill.levelDescriptors, '', '', '', ''].slice(0, 4)
          }
        : { name: '', category: '', icon: '', description: '', levelDescriptors: ['', '', '', ''] }
    )
  );
  const aliases = new FieldDraft({
    value: () => draft.aliases ?? [],
    format: (values) => values.join('\n'),
    parse: (value) => [...new Set(value.split(/\r?\n/).map((alias) => alias.trim()).filter(Boolean))],
    onChange: (values) => { draft.aliases = values; }
  });
  let jobContext = $state('');
  let isAddingCategory = $state(false);

  const categoryOptions = $derived.by(() => {
    const starters = STARTER_CATEGORY_KEYS.map((key) => $t(`skills.library.form.category_starters.${key}`));
    const known = [...new Set([...categories, ...starters])].filter(Boolean);

    return known.sort((a, b) => a.localeCompare(b, 'vi'));
  });
  const categoryValue = $derived(isAddingCategory ? NEW_CATEGORY : draft.category || NO_CATEGORY);

  function selectCategory(value: string) {
    isAddingCategory = value === NEW_CATEGORY;
    draft.category = value === NEW_CATEGORY || value === NO_CATEGORY ? '' : value;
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

    const result = await skillsApi.draftSkill(draft, jobContext);
    if (!result) return;

    draft.description = draft.description.trim() ? draft.description : result.description;
    draft.levelDescriptors = result.levelDescriptors.slice(0, 4);
  }

  async function handleSubmit(status?: 'DRAFT') {
    const saved = await skillsApi.saveSkill(skill?.id ?? null, { ...draft, status });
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
          <Select.Root type="single" value={categoryValue} onValueChange={selectCategory}>
            <Select.Trigger class="w-full" data-testid="skill-category">
              {#if isAddingCategory}
                {$t('skills.library.form.category_new')}
              {:else}
                {draft.category || $t('skills.library.no_category')}
              {/if}
            </Select.Trigger>
            <Select.Content>
              <Select.Item value={NO_CATEGORY}>{$t('skills.library.no_category')}</Select.Item>
              {#each categoryOptions as category (category)}
                <Select.Item value={category}>{category}</Select.Item>
              {/each}
              <Select.Separator />
              <Select.Item value={NEW_CATEGORY}>{$t('skills.library.form.category_new')}</Select.Item>
            </Select.Content>
          </Select.Root>
        </Field.Field>
      </div>
      {#if isAddingCategory}
        <InputField
          label={$t('skills.library.form.category_new_name')}
          placeholder={$t('skills.library.form.category_placeholder')}
          bind:value={draft.category}
          errorMessage={skillsApi.errors.category}
          testId="skill-category-new"
        />
      {/if}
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
      <TextareaField
        label={$t('learning_coach.skill_aliases')}
        helperMessage={$t('learning_coach.skill_aliases_hint')}
        bind:value={() => aliases.draft, (value) => aliases.input(value)}
        rows={2}
        errorMessage={skillsApi.errors.aliases}
      />

      <Field.Separator />

      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p class="text-sm font-medium">{$t('skills.library.form.levels')}</p>
          <p class="ui:text-muted-foreground text-xs">{$t('skills.library.form.levels_hint')}</p>
        </div>
        <Button variant="outline" size="sm" loading={skillsApi.isDrafting} onclick={draftWithAi}>
          <SparklesIcon size={14} />
          {$t('skills.library.form.ai_draft')}
        </Button>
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
      {#if !skill}
        <Button variant="secondary" disabled={skillsApi.isSaving} onclick={() => handleSubmit('DRAFT')}>{$t('learning_coach.save_draft')}</Button>
      {/if}
      <Button loading={skillsApi.isSaving} onclick={() => handleSubmit()} testId="skill-save">{$t('skills.actions.save')}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
