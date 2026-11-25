<script lang="ts">
  import { untrack } from 'svelte';
  import * as Dialog from '@cio/ui/base/dialog';
  import * as Field from '@cio/ui/base/field';
  import * as Select from '@cio/ui/base/select';
  import { Button } from '@cio/ui/base/button';
  import { Switch } from '@cio/ui/base/switch';
  import * as FileDropZone from '@cio/ui/custom/file-drop-zone';
  import { InputField } from '@cio/ui/custom/input-field';
  import { NumberField } from '@cio/ui/custom/number-field';
  import { TextareaField } from '@cio/ui/custom/textarea-field';
  import { SKILL_MAX_PER_ROLE } from '@cio/utils/validation/skills';
  import FileTextIcon from '@lucide/svelte/icons/file-text';
  import UploadIcon from '@lucide/svelte/icons/upload';
  import XIcon from '@lucide/svelte/icons/x';

  import { UploadImage } from '$features/ui';
  import { snackbar } from '$features/ui/snackbar/store';
  import { t } from '$lib/utils/functions/translations';
  import { uploadImage } from '$lib/utils/services/upload';
  import { skillsApi } from '../api/skills.svelte';
  import { SKILL_LEVEL_VALUES, skillLevelKey } from '../utils/skill-levels';
  import { millionsToVnd, vndToMillions } from '../utils/job-role-utils';
  import type { JobRole, JobRoleDraft, Skill } from '../utils/types';
  import SkillPicker from './skill-picker.svelte';

  interface Props {
    open: boolean;
    role: JobRole | null;
    skills: Skill[];
  }

  let { open = $bindable(), role, skills }: Props = $props();

  const DEFAULT_TARGET = 3;
  const JD_ACCEPT =
    '.pdf,.docx,.doc,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword';

  const draft = $state<JobRoleDraft>(
    untrack(() =>
      role
        ? {
            name: role.name,
            description: role.description,
            imageUrl: role.imageUrl,
            salaryMin: role.salaryMin,
            salaryMax: role.salaryMax,
            jdFileKey: role.jdFileKey,
            jdFileName: role.jdFileName,
            skills: role.skills.map((skill) => ({ ...skill }))
          }
        : {
            name: '',
            description: '',
            imageUrl: '',
            salaryMin: null,
            salaryMax: null,
            jdFileKey: '',
            jdFileName: '',
            skills: []
          }
    )
  );
  let pickedImage = $state<string | File | undefined>(undefined);
  let salaryMinMillions = $state(untrack(() => vndToMillions(draft.salaryMin)));
  let salaryMaxMillions = $state(untrack(() => vndToMillions(draft.salaryMax)));
  let isUploading = $state(false);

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

  function removeImage() {
    pickedImage = undefined;
    draft.imageUrl = '';
  }

  async function attachJobDescription(files: File[]) {
    const [file] = files;
    if (!file) return;

    isUploading = true;
    const fileKey = await skillsApi.uploadJobDescription(file);
    isUploading = false;
    if (!fileKey) return;

    draft.jdFileKey = fileKey;
    draft.jdFileName = file.name;
  }

  function removeJobDescription() {
    draft.jdFileKey = '';
    draft.jdFileName = '';
  }

  async function uploadPickedImage(): Promise<boolean> {
    if (!(pickedImage instanceof File)) return true;

    try {
      draft.imageUrl = await uploadImage(pickedImage);
      pickedImage = undefined;

      return true;
    } catch {
      snackbar.error('skills.roles.form.image_failed');

      return false;
    }
  }

  async function handleSubmit() {
    draft.salaryMin = millionsToVnd(salaryMinMillions);
    draft.salaryMax = millionsToVnd(salaryMaxMillions);
    if (draft.salaryMin !== null && draft.salaryMax !== null && draft.salaryMax < draft.salaryMin) {
      skillsApi.errors = { salaryMax: 'skills.roles.form.salary_order' };

      return;
    }

    isUploading = true;
    const imageReady = await uploadPickedImage();
    isUploading = false;
    if (!imageReady) return;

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

      <Field.Set>
        <Field.Legend>{$t('skills.roles.form.identity')}</Field.Legend>
        <Field.Group>
          <Field.Field>
            <Field.Label>{$t('skills.roles.form.image')}</Field.Label>
            <div class="flex flex-wrap items-center gap-3">
              <UploadImage
                bind:avatar={pickedImage}
                src={draft.imageUrl}
                widthHeight="w-20 h-20"
                shape="rounded-xl"
                isDisabled={isUploading}
              />
              <div class="min-w-0 flex-1">
                <Field.Description>{$t('skills.roles.form.image_hint')}</Field.Description>
                {#if draft.imageUrl || pickedImage}
                  <Button variant="outline" size="sm" class="mt-2" onclick={removeImage}>
                    {$t('skills.roles.form.image_remove')}
                  </Button>
                {/if}
              </div>
            </div>
          </Field.Field>

          <div class="grid gap-4 sm:grid-cols-2">
            <NumberField
              label={$t('skills.roles.form.salary_min')}
              placeholder="8"
              bind:value={salaryMinMillions}
              min={0}
              max={2000}
              step="any"
              allowEmpty
              testId="job-role-salary-min"
            />
            <NumberField
              label={$t('skills.roles.form.salary_max')}
              placeholder="12"
              bind:value={salaryMaxMillions}
              min={0}
              max={2000}
              step="any"
              allowEmpty
              errorMessage={skillsApi.errors.salaryMax ? $t(skillsApi.errors.salaryMax) : ''}
              testId="job-role-salary-max"
            />
          </div>

          <Field.Field>
            <Field.Label>{$t('skills.roles.form.jd')}</Field.Label>
            {#if draft.jdFileKey}
              <div class="flex items-center gap-2 rounded-md border px-3 py-2 text-sm" data-testid="job-role-jd-file">
                <FileTextIcon size={16} class="ui:text-primary custom shrink-0" />
                <span class="min-w-0 flex-1 truncate">{draft.jdFileName}</span>
                <Button
                  variant="secondary"
                  size="icon-sm"
                  aria-label={$t('skills.roles.form.jd_remove')}
                  onclick={removeJobDescription}
                >
                  <XIcon size={14} />
                </Button>
              </div>
            {:else}
              <FileDropZone.Root accept={JD_ACCEPT} maxFiles={1} fileCount={0} onUpload={attachJobDescription}>
                <FileDropZone.Trigger>
                  <span
                    class="ui:text-muted-foreground ui:hover:bg-muted/50 flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed px-3 py-4 text-sm"
                  >
                    <UploadIcon size={16} />
                    {$t(isUploading ? 'skills.roles.form.jd_uploading' : 'skills.roles.form.jd_upload')}
                  </span>
                </FileDropZone.Trigger>
              </FileDropZone.Root>
            {/if}
          </Field.Field>
        </Field.Group>
      </Field.Set>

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
                <Select.Trigger class="w-56" aria-label={$t('skills.roles.form.target')}>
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
      <Button loading={skillsApi.isSaving || isUploading} onclick={handleSubmit} testId="job-role-save"
        >{$t('skills.actions.save')}</Button
      >
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
