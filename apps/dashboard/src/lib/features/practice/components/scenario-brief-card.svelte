<script lang="ts">
  import LightbulbIcon from '@lucide/svelte/icons/lightbulb';
  import TargetIcon from '@lucide/svelte/icons/target';

  import { t } from '$lib/utils/functions/translations';
  import type { ScenarioBrief } from '$features/practice/utils/types';
  import { skillLevelKey } from '$features/skills/utils/skill-levels';

  interface Props {
    scenario: ScenarioBrief;
    /** Skills the call is graded on. */
    skills?: { id: string; name: string }[];
    passLevel?: number | null;
  }

  let { scenario, skills = [], passLevel = null }: Props = $props();
</script>

<section class="ui:bg-card min-w-0 rounded-2xl border p-5 wrap-break-word">
  <p class="text-sm font-semibold">{$t('practice.brief.title')}</p>
  <p class="ui:text-muted-foreground mt-3 text-sm leading-relaxed whitespace-pre-line">{scenario.persona}</p>

  {#if scenario.objective}
    <p class="ui:text-muted-foreground mt-4 flex gap-2 text-xs leading-relaxed">
      <TargetIcon class="ui:text-danger-foreground mt-0.5 size-3.5 shrink-0" />
      <span>
        <span class="ui:text-foreground font-semibold">{$t('practice.brief.objective')}</span>
        {scenario.objective}
      </span>
    </p>
  {/if}

  {#if skills.length}
    <div class="mt-4" data-testid="practice-graded-skills">
      <p class="text-xs font-semibold">{$t('practice.brief.graded_on')}</p>
      <ul class="mt-1.5 flex flex-wrap gap-1.5">
        {#each skills as skill (skill.id)}
          <li class="ui:bg-muted rounded-md px-2 py-0.5 text-xs">{skill.name}</li>
        {/each}
      </ul>
      {#if passLevel}
        <p class="ui:text-muted-foreground mt-1.5 text-xs">
          {$t('practice.result.rule', { level: $t(skillLevelKey(passLevel)) })}
        </p>
      {/if}
    </div>
  {/if}

  {#if scenario.tip}
    <p class="ui:bg-info-soft ui:text-info-foreground mt-4 flex gap-2 rounded-lg px-3 py-2.5 text-xs leading-relaxed">
      <LightbulbIcon class="mt-0.5 size-3.5 shrink-0" />
      <span>{scenario.tip}</span>
    </p>
  {/if}
</section>
