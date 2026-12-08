<script lang="ts">
  import * as Field from '@cio/ui/base/field';
  import * as Select from '@cio/ui/base/select';
  import { Switch } from '@cio/ui/base/switch';
  import { InputField } from '@cio/ui/custom/input-field';
  import { NumberField } from '@cio/ui/custom/number-field';
  import { TextareaField } from '@cio/ui/custom/textarea-field';
  import { ONBOARDING_PATH_KINDS, ONBOARDING_PATH_STATUSES } from '@cio/utils/validation/onboarding-path';

  import type { JobRole } from '$features/skills/utils/types';
  import { t } from '$lib/utils/functions/translations';
  import type { OnboardingPathMetaDraft } from '../utils/types';

  interface Props {
    draft: OnboardingPathMetaDraft;
    roles: JobRole[];
    showStatus?: boolean;
    titleError?: boolean;
    disabled?: boolean;
  }

  let { draft = $bindable(), roles, showStatus = true, titleError = false, disabled = false }: Props = $props();

  const NO_ROLE = 'none';

  const selectedRoleName = $derived(roles.find((role) => role.id === draft.jobRoleId)?.name);
</script>

<Field.Group class="min-w-0">
  <Field.Field>
    <Field.Label>{$t('onboarding_paths.form.kind')}</Field.Label>
    <Select.Root
      type="single"
      value={draft.kind}
      onValueChange={(value) => (draft.kind = value as OnboardingPathMetaDraft['kind'])}
      {disabled}
    >
      <Select.Trigger class="w-full sm:w-64" data-testid="onboarding-path-kind">
        {$t(`onboarding_paths.kinds.${draft.kind}`)}
      </Select.Trigger>
      <Select.Content>
        {#each ONBOARDING_PATH_KINDS as kind (kind)}
          <Select.Item value={kind}>{$t(`onboarding_paths.kinds.${kind}`)}</Select.Item>
        {/each}
      </Select.Content>
    </Select.Root>
    <Field.Description>{$t(`onboarding_paths.form.kind_hint_${draft.kind}`)}</Field.Description>
  </Field.Field>

  <InputField
    label={$t('onboarding_paths.form.title')}
    placeholder={$t('onboarding_paths.form.title_placeholder')}
    bind:value={draft.title}
    errorMessage={titleError ? $t('onboarding_paths.errors.title_required') : ''}
    isRequired
    isDisabled={disabled}
    testId="onboarding-path-title"
  />
  <TextareaField
    label={$t('onboarding_paths.form.description')}
    placeholder={$t('onboarding_paths.form.description_placeholder')}
    bind:value={draft.description}
    rows={2}
    {disabled}
  />

  <div class="grid gap-4 sm:grid-cols-2">
    <Field.Field>
      <Field.Label>{$t('onboarding_paths.form.job_role')}</Field.Label>
      <Select.Root
        type="single"
        value={draft.jobRoleId ?? NO_ROLE}
        onValueChange={(value) => (draft.jobRoleId = value === NO_ROLE ? null : value)}
        {disabled}
      >
        <Select.Trigger class="w-full">
          {selectedRoleName ?? $t('onboarding_paths.form.no_job_role')}
        </Select.Trigger>
        <Select.Content>
          <Select.Item value={NO_ROLE}>{$t('onboarding_paths.form.no_job_role')}</Select.Item>
          {#each roles as role (role.id)}
            <Select.Item value={role.id}>{role.name}</Select.Item>
          {/each}
        </Select.Content>
      </Select.Root>
      <Field.Description>{$t('onboarding_paths.form.job_role_hint')}</Field.Description>
    </Field.Field>

    <NumberField
      label={$t('onboarding_paths.form.target_days')}
      placeholder="30"
      bind:value={draft.targetDays}
      min={1}
      max={365}
      integer
      allowEmpty
      isDisabled={disabled}
      helperMessage={$t('onboarding_paths.form.target_days_hint')}
    />
  </div>

  <Field.Field orientation="horizontal">
    <Switch
      bind:checked={draft.isOpen}
      {disabled}
      data-testid="onboarding-path-open"
      aria-label={$t('onboarding_paths.form.is_open')}
    />
    <Field.Content>
      <Field.Label>{$t('onboarding_paths.form.is_open')}</Field.Label>
      <Field.Description>{$t('onboarding_paths.form.is_open_hint')}</Field.Description>
    </Field.Content>
  </Field.Field>

  {#if showStatus}
    <Field.Field>
      <Field.Label>{$t('onboarding_paths.form.status')}</Field.Label>
      <Select.Root
        type="single"
        value={draft.status}
        onValueChange={(value) => (draft.status = value as OnboardingPathMetaDraft['status'])}
        {disabled}
      >
        <Select.Trigger class="w-full sm:w-64">{$t(`onboarding_paths.status.${draft.status}`)}</Select.Trigger>
        <Select.Content>
          {#each ONBOARDING_PATH_STATUSES as status (status)}
            <Select.Item value={status}>{$t(`onboarding_paths.status.${status}`)}</Select.Item>
          {/each}
        </Select.Content>
      </Select.Root>
      <Field.Description>{$t('onboarding_paths.form.status_hint')}</Field.Description>
    </Field.Field>
  {/if}
</Field.Group>
