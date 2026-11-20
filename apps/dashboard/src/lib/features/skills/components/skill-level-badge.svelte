<script lang="ts">
  import { t } from '$lib/utils/functions/translations';
  import { SKILL_TONE_CLASS, skillGapTone, skillLevelKey } from '../utils/skill-levels';

  interface Props {
    level: number | null;
    targetLevel?: number | null;
    /** Shows "2/3" instead of the level name, for dense grids. */
    compact?: boolean;
  }

  let { level, targetLevel = null, compact = false }: Props = $props();

  const tone = $derived(skillGapTone(level, targetLevel));
  const label = $derived.by(() => {
    if (compact) return `${level ?? '–'}${targetLevel ? `/${targetLevel}` : ''}`;

    return level === null ? $t('skills.levels.none') : $t(skillLevelKey(level));
  });
  const title = $derived(
    targetLevel
      ? $t('skills.level_with_target', {
          level: level === null ? $t('skills.levels.none') : $t(skillLevelKey(level)),
          target: $t(skillLevelKey(targetLevel))
        })
      : undefined
  );
</script>

<span
  class="inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium tabular-nums {SKILL_TONE_CLASS[tone]}"
  {title}
>
  {label}
</span>
