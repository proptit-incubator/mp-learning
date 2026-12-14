<script lang="ts">
  import type { SkillReadiness } from '@cio/utils/functions/skill-readiness';

  import { t } from '$lib/utils/functions/translations';
  import { READINESS_TONE_CLASS, readinessTone } from '../utils/job-posting-utils';

  interface Props {
    readiness: SkillReadiness | null;
    metCount: number;
    requiredCount: number;
  }

  let { readiness, metCount, requiredCount }: Props = $props();

  const tone = $derived(readinessTone(readiness));
</script>

<span
  class="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium {READINESS_TONE_CLASS[tone]}"
  data-testid="job-readiness-badge"
>
  {$t(`job_postings.readiness.${tone}`)}
  {#if requiredCount > 0}
    <span class="tabular-nums opacity-80">{metCount}/{requiredCount}</span>
  {/if}
</span>
