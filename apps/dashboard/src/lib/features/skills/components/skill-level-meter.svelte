<script lang="ts">
  import { t } from '$lib/utils/functions/translations';
  import { SKILL_LEVEL_VALUES, skillGapTone, skillLevelKey, type SkillGapTone } from '../utils/skill-levels';

  interface Props {
    level: number | null;
    targetLevel?: number | null;
    /** Hides the level name next to the bar. */
    barOnly?: boolean;
  }

  let { level, targetLevel = null, barOnly = false }: Props = $props();

  const FILL: Record<SkillGapTone, string> = {
    met: 'bg-emerald-500',
    close: 'bg-amber-500',
    far: 'bg-rose-500',
    none: 'ui:bg-muted-foreground/30'
  };
  const TEXT: Record<SkillGapTone, string> = {
    met: 'text-emerald-700 dark:text-emerald-300',
    close: 'text-amber-700 dark:text-amber-300',
    far: 'text-rose-700 dark:text-rose-300',
    none: 'ui:text-muted-foreground'
  };

  const tone = $derived(skillGapTone(level, targetLevel));
  const levelName = $derived(level === null ? $t('skills.levels.none') : $t(skillLevelKey(level)));
  const label = $derived(
    targetLevel ? $t('skills.level_with_target', { level: levelName, target: $t(skillLevelKey(targetLevel)) }) : levelName
  );
</script>

<span class="inline-flex items-center gap-2" role="img" aria-label={label} title={label}>
  <span class="flex items-end gap-0.5">
    {#each SKILL_LEVEL_VALUES as step (step)}
      <span class="relative flex flex-col items-center">
        <span
          class="h-2 w-6 rounded-sm {level !== null && step <= level ? FILL[tone] : 'ui:bg-muted-foreground/20'}"
        ></span>
        {#if targetLevel === step}
          <span class="ui:bg-foreground absolute -bottom-1.5 h-1 w-1 rounded-full" aria-hidden="true"></span>
        {/if}
      </span>
    {/each}
  </span>
  {#if !barOnly}
    <span class="w-22 shrink-0 text-xs font-medium whitespace-nowrap {TEXT[tone]}">{levelName}</span>
  {/if}
</span>
