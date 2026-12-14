<script lang="ts">
  import * as Popover from '@cio/ui/base/popover';
  import { Button } from '@cio/ui/base/button';
  import { Input } from '@cio/ui/base/input';
  import { foldVietnamese } from '@cio/utils/functions/vietnamese';
  import TargetIcon from '@lucide/svelte/icons/target';

  import { t } from '$lib/utils/functions/translations';
  import SkillIcon from '$features/skills/components/skill-icon.svelte';
  import type { Skill } from '$features/skills/utils/types';

  interface Props {
    skills: Skill[];
    usedSkillIds: Set<string>;
    disabled?: boolean;
    onpick: (skill: Skill) => void;
  }

  let { skills, usedSkillIds, disabled = false, onpick }: Props = $props();

  let open = $state(false);
  let query = $state('');

  const available = $derived(
    skills.filter((skill) => {
      if (skill.status !== 'ACTIVE' || usedSkillIds.has(skill.id)) return false;

      const term = foldVietnamese(query.trim());

      return !term || foldVietnamese(`${skill.name} ${skill.categoryName ?? ''}`).includes(term);
    })
  );

  function pick(skill: Skill) {
    onpick(skill);
    open = false;
  }
</script>

<Popover.Root bind:open>
  <Popover.Trigger>
    {#snippet child({ props })}
      <Button {...props} variant="outline" size="sm" {disabled}>
        <TargetIcon size={14} />
        {$t('onboarding_paths.structure.add_skill')}
      </Button>
    {/snippet}
  </Popover.Trigger>
  <Popover.Content class="w-80 p-2" align="start">
    <Input bind:value={query} placeholder={$t('onboarding_paths.structure.search_skills')} class="mb-2 h-8" />
    {#if available.length === 0}
      <p class="ui:text-muted-foreground px-2 py-6 text-center text-sm">
        {$t('onboarding_paths.structure.no_skills')}
      </p>
    {:else}
      <ul class="max-h-64 overflow-y-auto">
        {#each available as skill (skill.id)}
          <li>
            <button
              type="button"
              class="ui:hover:bg-muted flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm"
              onclick={() => pick(skill)}
            >
              <SkillIcon icon={skill.icon} size={14} />
              <span class="min-w-0 flex-1 truncate">{skill.name}</span>
              {#if skill.categoryName}
                <span class="ui:text-muted-foreground shrink-0 text-xs">{skill.categoryName}</span>
              {/if}
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </Popover.Content>
</Popover.Root>
