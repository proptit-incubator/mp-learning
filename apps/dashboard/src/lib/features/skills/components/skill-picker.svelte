<script lang="ts">
  import * as Popover from '@cio/ui/base/popover';
  import { Button } from '@cio/ui/base/button';
  import { Input } from '@cio/ui/base/input';
  import { Checkbox } from '@cio/ui/base/checkbox';
  import XIcon from '@lucide/svelte/icons/x';
  import PlusIcon from '@lucide/svelte/icons/plus';

  import { t } from '$lib/utils/functions/translations';
  import { foldVietnamese } from '@cio/utils/functions/vietnamese';
  import type { Skill } from '../utils/types';
  import SkillIcon from './skill-icon.svelte';

  interface Props {
    skills: Skill[];
    selected: string[];
    max?: number;
    onchange: (skillIds: string[]) => void;
  }

  let { skills, selected, max = 12, onchange }: Props = $props();

  let open = $state(false);
  let query = $state('');

  const byId = $derived(new Map(skills.map((skill) => [skill.id, skill])));
  const filtered = $derived(
    skills.filter((skill) => {
      const term = foldVietnamese(query.trim());
      return !term || foldVietnamese(`${skill.name} ${skill.categoryName ?? ''}`).includes(term);
    })
  );

  function toggle(skillId: string) {
    if (selected.includes(skillId)) {
      onchange(selected.filter((id) => id !== skillId));
    } else if (selected.length < max) {
      onchange([...selected, skillId]);
    }
  }
</script>

<div class="flex flex-wrap items-center gap-2">
  {#each selected as skillId (skillId)}
    {@const skill = byId.get(skillId)}
    {#if skill}
      <span class="ui:bg-muted inline-flex items-center gap-1 rounded-md py-1 pr-1 pl-2 text-xs">
        {skill.name}
        <button
          type="button"
          class="ui:hover:text-foreground ui:text-muted-foreground rounded p-0.5"
          aria-label={$t('skills.picker.remove', { name: skill.name })}
          onclick={() => toggle(skillId)}
        >
          <XIcon size={12} />
        </button>
      </span>
    {/if}
  {/each}

  <Popover.Root bind:open>
    <Popover.Trigger>
      {#snippet child({ props })}
        <Button {...props} variant="outline" size="sm" disabled={selected.length >= max}>
          <PlusIcon size={14} />
          {$t('skills.picker.add')}
        </Button>
      {/snippet}
    </Popover.Trigger>
    <Popover.Content class="w-80 p-2" align="start">
      <Input bind:value={query} placeholder={$t('skills.picker.search')} class="mb-2 h-8" />
      {#if skills.length === 0}
        <p class="ui:text-muted-foreground px-2 py-4 text-center text-sm">{$t('skills.picker.empty_library')}</p>
      {:else}
        <ul class="max-h-64 overflow-y-auto">
          {#each filtered as skill (skill.id)}
            <li>
              <label class="ui:hover:bg-muted flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm">
                <Checkbox checked={selected.includes(skill.id)} onCheckedChange={() => toggle(skill.id)} />
                <SkillIcon icon={skill.icon} size={14} />
                <span class="min-w-0 flex-1 truncate">{skill.name}</span>
                {#if skill.categoryName}
                  <span class="ui:text-muted-foreground shrink-0 text-xs">{skill.categoryName}</span>
                {/if}
              </label>
            </li>
          {/each}
        </ul>
      {/if}
    </Popover.Content>
  </Popover.Root>
</div>
