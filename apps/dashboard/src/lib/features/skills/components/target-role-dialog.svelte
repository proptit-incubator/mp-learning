<script lang="ts">
  import * as Dialog from '@cio/ui/base/dialog';
  import { Button } from '@cio/ui/base/button';

  import { t } from '$lib/utils/functions/translations';
  import { skillsApi } from '../api/skills.svelte';
  import type { SkillProfile } from '../utils/types';
  import JobRoleFacts from './job-role-facts.svelte';
  import JobRoleImage from './job-role-image.svelte';

  interface Props {
    open: boolean;
    selectedId: string | null;
    profile: SkillProfile;
    onSaved: () => void;
  }

  let { open = $bindable(), selectedId = $bindable(), profile, onSaved }: Props = $props();

  const currentId = $derived(profile.jobRole?.id ?? null);

  async function save(jobRoleId: string | null) {
    const saved = await skillsApi.setMyJobRole(jobRoleId);
    if (!saved) return;

    open = false;
    onSaved();
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="max-h-[92vh] w-[95%] max-w-xl! overflow-y-auto">
    <Dialog.Header>
      <Dialog.Title>{$t('skills.target.dialog_title')}</Dialog.Title>
      <Dialog.Description>{$t('skills.target.dialog_hint')}</Dialog.Description>
    </Dialog.Header>

    <div class="grid gap-2" role="radiogroup" data-testid="target-role-options">
      {#each profile.rolePaths as path (path.id)}
        {@const selected = selectedId === path.id}
        <label
          class="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm transition-colors {selected
            ? 'ui:border-primary ui:bg-primary/5'
            : 'ui:hover:bg-muted/60'}"
        >
          <input
            type="radio"
            class="mt-1"
            name="target-role"
            value={path.id}
            checked={selected}
            onchange={() => (selectedId = path.id)}
          />
          <JobRoleImage imageUrl={path.imageUrl} size={36} />
          <span class="min-w-0 flex-1 space-y-1.5">
            <span class="flex flex-wrap items-center gap-x-2 font-medium">
              {path.name}
              {#if path.id === currentId}
                <span class="ui:text-primary text-xs font-normal">{$t('skills.target.badge')}</span>
              {/if}
            </span>
            <JobRoleFacts
              salaryMin={path.salaryMin}
              salaryMax={path.salaryMax}
              jdFileKey={path.jdFileKey}
              jdFileName={path.jdFileName}
            />
            <span class="ui:text-muted-foreground block text-xs">
              {$t('skills.journey.list.progress', { proven: path.provenSkillIds.length, total: path.skillIds.length })}
            </span>
          </span>
        </label>
      {/each}
    </div>

    <Dialog.Footer>
      {#if currentId}
        <Button
          variant="secondary"
          size="sm"
          class="sm:mr-auto"
          disabled={skillsApi.isSaving}
          onclick={() => save(null)}
          testId="target-role-clear"
        >
          {$t('skills.target.clear')}
        </Button>
      {/if}
      <Button variant="outline" size="sm" onclick={() => (open = false)}>{$t('skills.actions.cancel')}</Button>
      <Button
        size="sm"
        disabled={!selectedId || selectedId === currentId}
        loading={skillsApi.isSaving}
        onclick={() => save(selectedId)}
        testId="target-role-save"
      >
        {$t('skills.target.save')}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
