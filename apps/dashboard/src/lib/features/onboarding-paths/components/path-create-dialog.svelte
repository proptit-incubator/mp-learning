<script lang="ts">
  import { goto } from '$app/navigation';
  import * as Dialog from '@cio/ui/base/dialog';
  import { Button } from '@cio/ui/base/button';

  import type { JobRole } from '$features/skills/utils/types';
  import { t } from '$lib/utils/functions/translations';
  import { onboardingPathsApi } from '../api/onboarding-paths.svelte';
  import type { OnboardingPathMetaDraft } from '../utils/types';
  import PathMetaFields from './path-meta-fields.svelte';

  interface Props {
    open: boolean;
    roles: JobRole[];
  }

  let { open = $bindable(), roles }: Props = $props();

  const EMPTY_DRAFT: OnboardingPathMetaDraft = {
    title: '',
    description: '',
    jobRoleId: null,
    targetDays: null,
    status: 'DRAFT',
    kind: 'ONBOARDING',
    isOpen: false
  };

  let draft = $state<OnboardingPathMetaDraft>({ ...EMPTY_DRAFT });
  let triedSubmit = $state(false);

  const titleMissing = $derived(draft.title.trim() === '');

  function handleOpenChange(next: boolean) {
    open = next;
    if (next) return;

    draft = { ...EMPTY_DRAFT };
    triedSubmit = false;
  }

  async function handleSubmit() {
    triedSubmit = true;
    if (titleMissing) return;

    const pathId = await onboardingPathsApi.createPath(draft);
    if (!pathId) return;

    handleOpenChange(false);
    await goto(`/onboarding-paths/${pathId}`);
  }
</script>

<Dialog.Root {open} onOpenChange={handleOpenChange}>
  <Dialog.Content class="max-h-[92vh] w-[95%] max-w-xl! overflow-y-auto">
    <Dialog.Header>
      <Dialog.Title>{$t('onboarding_paths.create.title')}</Dialog.Title>
      <Dialog.Description>{$t('onboarding_paths.create.description')}</Dialog.Description>
    </Dialog.Header>

    <div class="py-2">
      <PathMetaFields bind:draft {roles} showStatus={false} titleError={triedSubmit && titleMissing} />
    </div>

    <Dialog.Footer>
      <Button variant="outline" onclick={() => handleOpenChange(false)}>{$t('onboarding_paths.actions.cancel')}</Button>
      <Button loading={onboardingPathsApi.isSaving} onclick={handleSubmit} testId="onboarding-path-create-submit">
        {$t('onboarding_paths.create.submit')}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
