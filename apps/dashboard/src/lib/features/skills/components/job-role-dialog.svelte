<script lang="ts">
  import { untrack } from 'svelte';
  import * as Dialog from '@cio/ui/base/dialog';
  import * as Field from '@cio/ui/base/field';
  import * as Select from '@cio/ui/base/select';
  import { Button } from '@cio/ui/base/button';
  import { Switch } from '@cio/ui/base/switch';
  import { InputField } from '@cio/ui/custom/input-field';
  import { TextareaField } from '@cio/ui/custom/textarea-field';
  import { SKILL_MAX_PER_ROLE } from '@cio/utils/validation/skills';

  import { t } from '$lib/utils/functions/translations';
  import { skillsApi } from '../api/skills.svelte';
  import { SKILL_LEVEL_VALUES, skillLevelKey } from '../utils/skill-levels';
  import type { JobRole, JobRoleDraft, Skill } from '../utils/types';
  import SkillPicker from './skill-picker.svelte';

  interface Props {
    open: boolean;
    role: JobRole | null;
    skills: Skill[];
  }

  let { open = $bindable(), role, skills }: Props = $props();

  const DEFAULT_TARGET = 3;

  const draft = $state<JobRoleDraft>(
    untrack(() =>
      role
        ? { name: role.name, description: role.description, skills: role.skills.map((skill) => ({ ...skill })) }
        : { name: '', description: '', skills: [] }
    )
  );

  const skillById = $derived(new Map(skills.map((skill) => [skill.id, skill])));

  function handleOpenChange(nextOpen: boolean) {
    open = nextOpen;
    if (!nextOpen) skillsApi.resetErrors();
  }

  function setSkills(skillIds: string[]) {
    const existing = new Map(draft.skills.map((skill) => [skill.skillId, skill]));
    draft.skills = skillIds.map(
      (skillId) => existing.get(skillId) ?? { skillId, targetLevel: DEFAULT_TARGET, isCore: true }
    );
  }

  async function handleSubmit() {
    const saved = await skillsApi.saveRole(role?.id ?? null, draft);
    if (saved) handleOpenChange(false);
  }
</script>

<Dialog.Root {open} onOpenChange={handleOpenChange}>
  <Dialog.Content class="max-h-[92vh] w-[95%] max-w-2xl! overflow-y-auto">
    <Dialog.Header>
      <Dialog.Title>{$t(role ? 'skills.roles.form.edit_title' : 'skills.roles.form.create_title')}</Dialog.Title>
      <Dialog.Description>{$t('skills.roles.form.description')}</Dialog.Description>
    </Dialog.Header>

    <Field.Group class="min-w-0 py-2">
      <InputField
        label={$t('skills.roles.form.name')}
        placeholder={$t('skills.roles.form.name_placeholder')}
        bind:value={draft.name}
        errorMessage={skillsApi.errors.name}
        isRequired
        testId="job-role-name"
      />
      <TextareaField label={$t('skills.roles.form.summary')} bind:value={draft.description} rows={2} />

      <Field.Separator />

      <div>
        <p class="text-sm font-medium">{$t('skills.roles.form.skills')}</p>
        <p class="ui:text-muted-foreground mb-2 text-xs">{$t('skills.roles.form.skills_hint')}</p>
        <SkillPicker
          {skills}
          selected={draft.skills.map((skill) => skill.skillId)}
          max={SKILL_MAX_PER_ROLE}
          onchange={setSkills}
        />
      </div>

      {#if draft.skills.length}
        <div class="divide-y rounded-md border">
          {#each draft.skills as roleSkill (roleSkill.skillId)}
            <div class="flex flex-wrap items-center gap-3 px-3 py-2">
              <span class="min-w-0 flex-1 truncate text-sm">{skillById.get(roleSkill.skillId)?.name ?? '—'}</span>
              <Select.Root
                type="single"
                value={String(roleSkill.targetLevel)}
                onValueChange={(value) => (roleSkill.targetLevel = Number(value))}
              >
                <Select.Trigger class="w-40" aria-label={$t('skills.roles.form.target')}>
                  {$t('skills.roles.form.target_short', { level: $t(skillLevelKey(roleSkill.targetLevel)) })}
                </Select.Trigger>
                <Select.Content>
                  {#each SKILL_LEVEL_VALUES as level (level)}
                    <Select.Item value={String(level)}>{level}. {$t(skillLevelKey(level))}</Select.Item>
                  {/each}
                </Select.Content>
              </Select.Root>
              <label class="flex items-center gap-2 text-xs">
                <Switch bind:checked={roleSkill.isCore} />
                {$t('skills.roles.form.core')}
              </label>
            </div>
          {/each}
        </div>
      {/if}
    </Field.Group>

    <Dialog.Footer>
      <Button variant="outline" onclick={() => handleOpenChange(false)}>{$t('skills.actions.cancel')}</Button>
      <Button loading={skillsApi.isSaving} onclick={handleSubmit} testId="job-role-save"
        >{$t('skills.actions.save')}</Button
      >
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
