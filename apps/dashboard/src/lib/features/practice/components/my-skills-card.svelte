<script lang="ts">
  import { Skeleton } from '@cio/ui/base/skeleton';
  import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';

  import { t } from '$lib/utils/functions/translations';
  import SkillLevelMeter from '$features/skills/components/skill-level-meter.svelte';
  import type { PracticeHome } from '$features/practice/utils/types';

  interface Props {
    home: PracticeHome | null;
    selectedSkillId: string;
    onSelect: (skillId: string) => void;
  }

  let { home, selectedSkillId, onSelect }: Props = $props();

  const met = $derived(home?.skills.filter((skill) => (skill.level ?? 0) >= skill.targetLevel).length ?? 0);
</script>

<section class="ui:bg-card rounded-2xl border p-5">
  <div class="flex items-center justify-between gap-2">
    <p class="text-sm font-semibold">{$t('practice.my_skills.title')}</p>
    <a href="/lms/skills" class="ui:text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline">
      {$t('practice.my_skills.details')}<ArrowRightIcon class="size-3" />
    </a>
  </div>

  {#if !home}
    <Skeleton class="mt-3 h-24 w-full rounded-lg" />
  {:else if !home.jobRole}
    <p class="ui:text-muted-foreground mt-2 text-xs">{$t('practice.my_skills.no_role')}</p>
  {:else if home.skills.length === 0}
    <p class="ui:text-muted-foreground mt-2 text-xs">
      {$t('practice.my_skills.no_skills', { role: home.jobRole.name })}
    </p>
  {:else}
    <p class="ui:text-muted-foreground mt-1 text-xs">
      {$t('practice.my_skills.summary', { role: home.jobRole.name, met, total: home.skills.length })}
    </p>
    <p class="ui:text-muted-foreground mt-2 flex items-center gap-1.5 text-[11px]">
      <span class="ui:bg-foreground inline-block h-1 w-1 rounded-full"></span>{$t('practice.my_skills.target_legend')}
    </p>
    <ul class="mt-2 flex flex-col gap-0.5">
      {#each home.skills as skill (skill.skillId)}
        <li>
          <button
            type="button"
            class="ui:hover:bg-muted/60 block w-full rounded-lg px-2 py-2 text-left {selectedSkillId === skill.skillId
              ? 'ui:bg-muted'
              : ''}"
            title={$t('practice.my_skills.filter_hint')}
            onclick={() => onSelect(selectedSkillId === skill.skillId ? '' : skill.skillId)}
          >
            <span class="block truncate text-sm">{skill.name}</span>
            <span class="mt-1.5 block"><SkillLevelMeter level={skill.level} targetLevel={skill.targetLevel} /></span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</section>
