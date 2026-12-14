<script lang="ts">
  import { cn } from '@cio/ui/tools';
  import { ONBOARDING_PATH_STATUSES } from '@cio/utils/validation/onboarding-path';
  import ArchiveIcon from '@lucide/svelte/icons/archive';
  import PencilLineIcon from '@lucide/svelte/icons/pencil-line';
  import RadioTowerIcon from '@lucide/svelte/icons/radio-tower';
  import type { Component } from 'svelte';

  import { t } from '$lib/utils/functions/translations';
  import { PATH_STATUS_TONE } from '../utils/onboarding-path-utils';
  import type { OnboardingPathStatus } from '../utils/types';

  interface Props {
    status: OnboardingPathStatus;
    savedStatus: OnboardingPathStatus;
    disabled?: boolean;
  }

  let { status = $bindable(), savedStatus, disabled = false }: Props = $props();

  const STATUS_ICON: Record<OnboardingPathStatus, Component> = {
    DRAFT: PencilLineIcon,
    ACTIVE: RadioTowerIcon,
    ARCHIVED: ArchiveIcon
  };

  const tone = $derived(PATH_STATUS_TONE[status]);
  const isPending = $derived(status !== savedStatus);
</script>

<section
  class={cn('rounded-2xl border-2 p-4 transition-colors', tone.ring, tone.soft)}
  aria-labelledby="path-status-heading"
  data-testid="onboarding-path-status"
>
  <div class="flex items-center justify-between gap-2">
    <h2 id="path-status-heading" class="text-xs font-semibold tracking-wide uppercase">
      {$t('onboarding_paths.form.status')}
    </h2>
    {#if isPending}
      <span class="ui:bg-background/80 ui:text-foreground rounded-full px-2 py-0.5 text-[11px] font-medium">
        {$t('onboarding_paths.status_control.unsaved')}
      </span>
    {/if}
  </div>

  <div class="ui:bg-background/70 mt-3 grid grid-cols-3 gap-1 rounded-xl p-1" role="radiogroup">
    {#each ONBOARDING_PATH_STATUSES as option (option)}
      {@const Icon = STATUS_ICON[option]}
      {@const selected = status === option}
      <button
        type="button"
        role="radio"
        aria-checked={selected}
        {disabled}
        class={cn(
          'flex flex-col items-center gap-1 rounded-lg px-2 py-2 text-xs font-medium transition-all disabled:cursor-not-allowed disabled:opacity-60',
          selected
            ? cn('ui:bg-card ui:text-foreground shadow-sm ring-2', PATH_STATUS_TONE[option].ring)
            : 'ui:text-muted-foreground ui:hover:bg-card/60 ui:hover:text-foreground'
        )}
        onclick={() => (status = option)}
        data-testid={`onboarding-path-status-${option}`}
      >
        <span class="flex items-center gap-1.5">
          <span class={cn('size-2 rounded-full', PATH_STATUS_TONE[option].dot)}></span>
          <Icon size={14} />
        </span>
        {$t(`onboarding_paths.status.${option}`)}
      </button>
    {/each}
  </div>

  <p class="mt-3 text-xs leading-relaxed">{$t(`onboarding_paths.status_control.hint_${status}`)}</p>
</section>
