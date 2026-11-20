<script lang="ts">
  import { untrack } from 'svelte';
  import * as Dialog from '@cio/ui/base/dialog';
  import * as Field from '@cio/ui/base/field';
  import { Button } from '@cio/ui/base/button';
  import { InputField } from '@cio/ui/custom/input-field';
  import { TextareaField } from '@cio/ui/custom/textarea-field';
  import SparklesIcon from '@lucide/svelte/icons/sparkles';

  import { t } from '$lib/utils/functions/translations';
  import { skillsApi } from '../api/skills.svelte';
  import { SKILL_LEVEL_VALUES, skillLevelKey } from '../utils/skill-levels';
  import type { Skill, SkillDraft } from '../utils/types';

  interface Props {
    open: boolean;
    skill: Skill | null;
  }

  let { open = $bindable(), skill }: Props = $props();

  const draft = $state<SkillDraft>(
    untrack(() =>
      skill
        ? {
            name: skill.name,
            category: skill.category,
            description: skill.description,
            levelDescriptors: [...skill.levelDescriptors, '', '', '', ''].slice(0, 4)
          }
        : { name: '', category: '', description: '', levelDescriptors: ['', '', '', ''] }
    )
  );
  let jobContext = $state('');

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
        <InputField
          label={$t('skills.library.form.category')}
          placeholder={$t('skills.library.form.category_placeholder')}
          bind:value={draft.category}
          errorMessage={skillsApi.errors.category}
        />
      </div>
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
      <Button loading={skillsApi.isSaving} onclick={handleSubmit} testId="skill-save">{$t('skills.actions.save')}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
