<script lang="ts">
  import * as Dialog from '@cio/ui/base/dialog';
  import { Button } from '@cio/ui/base/button';
  import { TextareaField } from '@cio/ui/custom/textarea-field';

  import { t } from '$lib/utils/functions/translations';
  import { skillsApi } from '../api/skills.svelte';
  import type { SkillProfileEntry } from '../utils/types';
  import SkillLevelPicker from './skill-level-picker.svelte';

  interface Props {
    open: boolean;
    entry: SkillProfileEntry;
    profileId: string;
    asManager: boolean;
    onSaved: () => void;
  }

  let { open = $bindable(), entry, profileId, asManager, onSaved }: Props = $props();

  let level = $state<number | null>(null);
  let comment = $state('');

  async function submit() {
    if (level === null) return;

    const saved = await skillsApi.rate(profileId, entry.skill.id, level, comment);
    if (!saved) return;

    open = false;
    onSaved();
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="max-h-[92vh] w-[95%] max-w-xl! overflow-y-auto">
    <Dialog.Header>
      <Dialog.Title>
        {$t(asManager ? 'skills.rating.manager_title' : 'skills.rating.self_title', { skill: entry.skill.name })}
      </Dialog.Title>
      <Dialog.Description>
        {$t(asManager ? 'skills.rating.manager_hint' : 'skills.rating.self_hint')}
      </Dialog.Description>
    </Dialog.Header>

    <SkillLevelPicker
      bind:value={level}
      levelDescriptors={entry.skill.levelDescriptors}
      targetLevel={entry.targetLevel}
      name={`rate-${entry.skill.id}`}
    />
    {#if asManager}
      <TextareaField
        label={$t('skills.rating.comment')}
        placeholder={$t('skills.rating.comment_placeholder')}
        bind:value={comment}
        rows={2}
      />
    {/if}

    <Dialog.Footer>
      <Button variant="outline" onclick={() => (open = false)}>{$t('skills.actions.cancel')}</Button>
      <Button disabled={level === null} loading={skillsApi.isSaving} onclick={submit} testId="skill-rating-save">
        {$t('skills.rating.save')}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
