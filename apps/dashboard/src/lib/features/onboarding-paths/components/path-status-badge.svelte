<script lang="ts">
  import { cn } from '@cio/ui/tools';

  import { t } from '$lib/utils/functions/translations';
  import { PATH_STATUS_TONE } from '../utils/onboarding-path-utils';
  import type { OnboardingPathStatus } from '../utils/types';

  interface Props {
    status: OnboardingPathStatus;
    size?: 'sm' | 'md';
    class?: string;
  }

  let { status, size = 'sm', class: className }: Props = $props();

  const tone = $derived(PATH_STATUS_TONE[status]);
</script>

<span
  class={cn(
    'inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full font-medium whitespace-nowrap',
    size === 'md' ? 'px-3 py-1 text-sm' : 'px-2 py-0.5 text-xs',
    tone.soft,
    className
  )}
  data-status={status}
>
  <span class={cn('size-2 rounded-full', tone.dot, status === 'ACTIVE' && 'animate-pulse')}></span>
  {$t(`onboarding_paths.status.${status}`)}
</span>
