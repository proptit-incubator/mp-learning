<script lang="ts">
  import BanknoteIcon from '@lucide/svelte/icons/banknote';
  import FileTextIcon from '@lucide/svelte/icons/file-text';

  import { t } from '$lib/utils/functions/translations';
  import { skillsApi } from '../api/skills.svelte';
  import { formatSalaryRange } from '../utils/job-role-utils';

  interface Props {
    salaryMin: number | null;
    salaryMax: number | null;
    jdFileKey: string;
    jdFileName: string;
  }

  let { salaryMin, salaryMax, jdFileKey, jdFileName }: Props = $props();

  const salary = $derived(formatSalaryRange(salaryMin, salaryMax));
</script>

{#if salary || jdFileKey}
  <div class="flex flex-wrap items-center gap-2 text-xs" data-testid="job-role-facts">
    {#if salary}
      <span
        class="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 font-semibold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
      >
        <BanknoteIcon size={13} class="custom" aria-hidden="true" />{salary}
      </span>
    {/if}
    {#if jdFileKey}
      <button
        type="button"
        class="ui:text-primary ui:hover:bg-primary/10 inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium"
        title={jdFileName}
        onclick={() => skillsApi.openJobDescription(jdFileKey)}
      >
        <FileTextIcon size={13} class="custom shrink-0" aria-hidden="true" />
        <span class="truncate">{$t('skills.roles.jd_open')}</span>
      </button>
    {/if}
  </div>
{/if}
