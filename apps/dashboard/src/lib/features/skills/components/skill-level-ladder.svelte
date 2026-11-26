<script lang="ts">
  import CheckIcon from '@lucide/svelte/icons/check';

  import { t } from '$lib/utils/functions/translations';
  import { SKILL_LEVEL_VALUES, skillLevelKey } from '../utils/skill-levels';

  interface Props {
    level: number | null;
    targetLevel: number | null;
    descriptors: string[];
    /** Addresses the reader as the owner of the level ("you are here") instead of naming it neutrally. */
    isSelf?: boolean;
    /** Paints the current level green when it is at target and backed by a verified source. */
    isProven?: boolean;
  }

  let { level, targetLevel, descriptors, isSelf = false, isProven = false }: Props = $props();

  const isMet = $derived(level !== null && targetLevel !== null && level >= targetLevel);
  const currentKey = $derived(isSelf ? 'skills.journey.detail.here' : 'skills.profile.current_level');
  const currentMetKey = $derived(isSelf ? 'skills.journey.detail.here_and_target' : 'skills.profile.current_level_met');
</script>

<ol class="grid gap-2 lg:grid-cols-4" data-testid="skill-level-ladder">
  {#each SKILL_LEVEL_VALUES as step (step)}
    {@const isCurrent = step === level}
    {@const isTarget = step === targetLevel}
    {@const isPassed = level !== null && step < level}
    {@const isAhead = level === null || step > level}
    {@const descriptor = descriptors[step - 1] ?? ''}
    <li
      class="rounded-xl border p-3.5 {isCurrent
        ? isMet && isProven
          ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30'
          : 'ui:border-primary/50 ui:bg-primary/5'
        : isTarget && isAhead
          ? 'ui:border-primary/50 ui:bg-card border-dashed'
          : 'ui:bg-card'}"
      aria-current={isCurrent ? 'step' : undefined}
    >
      <p class="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span
          class="flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums {isCurrent
            ? isMet && isProven
              ? 'bg-emerald-600 text-white'
              : 'ui:bg-primary ui:text-primary-foreground'
            : isPassed
              ? 'ui:bg-muted ui:text-muted-foreground'
              : 'ui:text-muted-foreground border'}"
          aria-hidden="true"
        >
          {#if isPassed}<CheckIcon size={13} />{:else}{step}{/if}
        </span>
        <span class="text-sm font-semibold {isAhead && !isTarget ? 'ui:text-muted-foreground' : ''}">
          {$t(skillLevelKey(step))}
        </span>
        {#if isCurrent}
          <span
            class="ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap {isMet && isProven
              ? 'bg-emerald-600 text-white'
              : 'ui:bg-primary ui:text-primary-foreground'}"
          >
            {$t(isTarget ? currentMetKey : currentKey)}
          </span>
        {:else if isTarget}
          <span
            class="ui:bg-primary/10 ui:text-primary ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap"
          >
            {$t('skills.profile.target_level')}
          </span>
        {/if}
      </p>
      {#if descriptor}
        <p class="ui:text-muted-foreground mt-2 text-sm text-pretty">{descriptor}</p>
      {/if}
    </li>
  {/each}
</ol>
