<script lang="ts">
  import * as Dialog from '@cio/ui/base/dialog';
  import { Button } from '@cio/ui/base/button';

  import { t } from '$lib/utils/functions/translations';
  import { onboardingPathsApi } from '../api/onboarding-paths.svelte';
  import type { OnboardingPathMember, OnboardingPathSummary } from '../utils/types';
  import PathMembersPanel from './path-members-panel.svelte';

  let viewing = $state<OnboardingPathSummary | null>(null);
  let members = $state<OnboardingPathMember[] | null>(null);
  let dialogOpen = $state(false);

  const activePaths = $derived((onboardingPathsApi.paths ?? []).filter((path) => path.status === 'ACTIVE'));

  async function loadMembers() {
    if (!viewing) return;

    members = await onboardingPathsApi.listMembers(viewing.id);
  }

  async function open(path: OnboardingPathSummary) {
    viewing = path;
    members = null;
    dialogOpen = true;
    await loadMembers();
  }
</script>

{#if activePaths.length}
  <section class="space-y-3">
    <div>
      <h2 class="text-base font-semibold">{$t('onboarding_paths.team.title')}</h2>
      <p class="ui:text-muted-foreground text-sm">{$t('onboarding_paths.team.subtitle')}</p>
    </div>
    <ul class="divide-y rounded-2xl border">
      {#each activePaths as path (path.id)}
        <li class="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <span class="min-w-0">
            <span class="block truncate font-medium">{path.title}</span>
            {#if path.jobRoleName}
              <span class="ui:text-muted-foreground block truncate text-xs">{path.jobRoleName}</span>
            {/if}
          </span>
          <Button variant="outline" size="sm" onclick={() => open(path)}>{$t('onboarding_paths.team.view')}</Button>
        </li>
      {/each}
    </ul>
  </section>
{/if}

<Dialog.Root bind:open={dialogOpen}>
  <Dialog.Content class="max-h-[92vh] w-[95%] max-w-4xl! overflow-y-auto">
    <Dialog.Header>
      <Dialog.Title>{viewing?.title ?? ''}</Dialog.Title>
      <Dialog.Description>{$t('onboarding_paths.team.dialog_description')}</Dialog.Description>
    </Dialog.Header>
    {#if viewing}
      <PathMembersPanel
        pathId={viewing.id}
        pathTitle={viewing.title}
        isActive
        pathKind={viewing.kind}
        canAssign={false}
        {members}
        onchange={loadMembers}
      />
    {/if}
  </Dialog.Content>
</Dialog.Root>
