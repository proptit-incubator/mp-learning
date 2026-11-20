<script lang="ts">
  import { t } from '$lib/utils/functions/translations';
  import { SKILL_LEVEL_VALUES, skillLevelKey } from '../utils/skill-levels';

  interface Props {
    value: number | null;
    levelDescriptors: string[];
    /** Marks the role's target level. */
    targetLevel?: number | null;
    name: string;
  }

  let { value = $bindable(), levelDescriptors, targetLevel = null, name }: Props = $props();
</script>

<div class="grid gap-2" role="radiogroup">
  {#each SKILL_LEVEL_VALUES as level (level)}
    {@const selected = value === level}
    <label
      class="flex cursor-pointer gap-3 rounded-md border p-3 text-sm transition-colors {selected
        ? 'ui:border-primary ui:bg-primary/5'
        : 'ui:hover:bg-muted/60'}"
    >
      <input type="radio" class="mt-1" {name} value={level} checked={selected} onchange={() => (value = level)} />
      <span class="min-w-0">
        <span class="flex items-center gap-2 font-medium">
          {level}. {$t(skillLevelKey(level))}
          {#if targetLevel === level}
            <span class="ui:text-primary text-xs font-normal">{$t('skills.target_marker')}</span>
          {/if}
        </span>
        {#if levelDescriptors[level - 1]?.trim()}
          <span class="ui:text-muted-foreground mt-0.5 block">{levelDescriptors[level - 1]}</span>
        {/if}
      </span>
    </label>
  {/each}
</div>
