<script lang="ts">
  import { untrack } from 'svelte';
  import * as Dialog from '@cio/ui/base/dialog';
  import * as Field from '@cio/ui/base/field';
  import * as Select from '@cio/ui/base/select';
  import { Button } from '@cio/ui/base/button';
  import { Input } from '@cio/ui/base/input';
  import { InputField } from '@cio/ui/custom/input-field';
  import { NumberField } from '@cio/ui/custom/number-field';
  import { TextareaField } from '@cio/ui/custom/textarea-field';
  import { JOB_EMPLOYMENT_TYPES, JOB_POSTING_STATUSES } from '@cio/utils/validation/job-postings';

  import { t } from '$lib/utils/functions/translations';
  import type { JobRole } from '$features/skills/utils/types';
  import { jobPostingsApi } from '../api/job-postings.svelte';
  import type { JobPostingDraft, ManagedJobPosting } from '../utils/types';

  interface Props {
    open: boolean;
    posting: ManagedJobPosting | null;
    roles: JobRole[];
  }

  let { open = $bindable(), posting, roles }: Props = $props();

  const draft = $state<JobPostingDraft>(
    untrack(() =>
      posting
        ? {
            jobRoleId: posting.jobRoleId,
            title: posting.title,
            description: posting.description,
            department: posting.department,
            location: posting.location,
            employmentType: posting.employmentType,
            openings: posting.openings,
            closesAt: posting.closesAt,
            status: posting.status
          }
        : {
            jobRoleId: '',
            title: '',
            description: '',
            department: '',
            location: '',
            employmentType: 'FULL_TIME',
            openings: 1,
            closesAt: null,
            status: 'DRAFT'
          }
    )
  );
  let openings = $state<number | null>(untrack(() => draft.openings));

  const selectedRole = $derived(roles.find((role) => role.id === draft.jobRoleId) ?? null);

  function handleOpenChange(nextOpen: boolean) {
    open = nextOpen;
    if (!nextOpen) jobPostingsApi.resetErrors();
  }

  function pickRole(jobRoleId: string) {
    const previousRoleName = selectedRole?.name ?? '';
    draft.jobRoleId = jobRoleId;
    if (!draft.title.trim() || draft.title === previousRoleName) {
      draft.title = roles.find((role) => role.id === jobRoleId)?.name ?? draft.title;
    }
  }

  async function handleSubmit() {
    if (!draft.jobRoleId) {
      jobPostingsApi.errors = { jobRoleId: $t('job_postings.form.role_required') };

      return;
    }

    draft.openings = openings ?? 1;
    const saved = await jobPostingsApi.savePosting(posting?.id ?? null, draft);
    if (saved) handleOpenChange(false);
  }
</script>

<Dialog.Root {open} onOpenChange={handleOpenChange}>
  <Dialog.Content class="max-h-[92vh] w-[95%] max-w-2xl! overflow-y-auto">
    <Dialog.Header>
      <Dialog.Title>{$t(posting ? 'job_postings.form.edit_title' : 'job_postings.form.create_title')}</Dialog.Title>
      <Dialog.Description>{$t('job_postings.form.description')}</Dialog.Description>
    </Dialog.Header>

    <Field.Group class="min-w-0 py-2">
      <Field.Set>
        <Field.Legend>{$t('job_postings.form.basics')}</Field.Legend>
        <Field.Group>
          <Field.Field>
            <Field.Label>{$t('job_postings.form.role')}</Field.Label>
            <Select.Root type="single" value={draft.jobRoleId} onValueChange={pickRole}>
              <Select.Trigger class="w-full" data-testid="job-posting-role">
                {selectedRole?.name ?? $t('job_postings.form.role_placeholder')}
              </Select.Trigger>
              <Select.Content>
                {#each roles as role (role.id)}
                  <Select.Item value={role.id}>{role.name}</Select.Item>
                {/each}
              </Select.Content>
            </Select.Root>
            <Field.Description>{$t('job_postings.form.role_hint')}</Field.Description>
            {#if jobPostingsApi.errors.jobRoleId}
              <Field.Error>{jobPostingsApi.errors.jobRoleId}</Field.Error>
            {/if}
          </Field.Field>

          <InputField
            label={$t('job_postings.form.title')}
            placeholder={$t('job_postings.form.title_placeholder')}
            bind:value={draft.title}
            errorMessage={jobPostingsApi.errors.title}
            isRequired
            testId="job-posting-title"
          />

          <TextareaField
            label={$t('job_postings.form.body')}
            helperMessage={$t('job_postings.form.body_hint')}
            bind:value={draft.description}
            errorMessage={jobPostingsApi.errors.description}
            rows={10}
            testId="job-posting-description"
          />
        </Field.Group>
      </Field.Set>

      <Field.Separator />

      <Field.Set>
        <Field.Legend>{$t('job_postings.form.details')}</Field.Legend>
        <Field.Group>
          <div class="grid gap-4 sm:grid-cols-2">
            <InputField
              label={$t('job_postings.form.department')}
              bind:value={draft.department}
              errorMessage={jobPostingsApi.errors.department}
            />
            <InputField
              label={$t('job_postings.form.location')}
              bind:value={draft.location}
              errorMessage={jobPostingsApi.errors.location}
            />
            <Field.Field>
              <Field.Label>{$t('job_postings.form.employment_type')}</Field.Label>
              <Select.Root
                type="single"
                value={draft.employmentType}
                onValueChange={(value) =>
                  (draft.employmentType = JOB_EMPLOYMENT_TYPES.find((type) => type === value) ?? draft.employmentType)}
              >
                <Select.Trigger class="w-full">{$t(`job_postings.employment.${draft.employmentType}`)}</Select.Trigger>
                <Select.Content>
                  {#each JOB_EMPLOYMENT_TYPES as type (type)}
                    <Select.Item value={type}>{$t(`job_postings.employment.${type}`)}</Select.Item>
                  {/each}
                </Select.Content>
              </Select.Root>
            </Field.Field>
            <NumberField
              label={$t('job_postings.form.openings')}
              bind:value={openings}
              min={1}
              max={999}
              errorMessage={jobPostingsApi.errors.openings}
              testId="job-posting-openings"
            />
            <Field.Field>
              <Field.Label>{$t('job_postings.form.closes_at')}</Field.Label>
              <Input
                type="date"
                value={draft.closesAt ?? ''}
                oninput={(event) => (draft.closesAt = event.currentTarget.value || null)}
                data-testid="job-posting-closes-at"
              />
              <Field.Description>{$t('job_postings.form.closes_at_hint')}</Field.Description>
            </Field.Field>
            <Field.Field>
              <Field.Label>{$t('job_postings.form.status')}</Field.Label>
              <Select.Root
                type="single"
                value={draft.status}
                onValueChange={(value) =>
                  (draft.status = JOB_POSTING_STATUSES.find((status) => status === value) ?? draft.status)}
              >
                <Select.Trigger class="w-full">{$t(`job_postings.status.${draft.status}`)}</Select.Trigger>
                <Select.Content>
                  {#each JOB_POSTING_STATUSES as status (status)}
                    <Select.Item value={status}>{$t(`job_postings.status.${status}`)}</Select.Item>
                  {/each}
                </Select.Content>
              </Select.Root>
            </Field.Field>
          </div>
        </Field.Group>
      </Field.Set>
    </Field.Group>

    <Dialog.Footer>
      <Button variant="outline" onclick={() => handleOpenChange(false)}>{$t('job_postings.actions.cancel')}</Button>
      <Button loading={jobPostingsApi.isSaving} onclick={handleSubmit} testId="job-posting-save">
        {$t('job_postings.actions.save')}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
