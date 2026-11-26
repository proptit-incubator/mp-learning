<script lang="ts">
  import BriefcaseIcon from '@lucide/svelte/icons/briefcase';
  import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';

  import { t } from '$lib/utils/functions/translations';
  import type { TeamSkills } from '../utils/types';

  interface Props {
    readiness: TeamSkills['readiness'];
    onselect: (jobRoleId: string) => void;
  }

  let { readiness, onselect }: Props = $props();

  const rows = $derived([...readiness].sort((a, b) => a.ready / a.total - b.ready / b.total));
</script>

<section class="ui:bg-card flex flex-col rounded-xl border" data-testid="role-readiness">
  <header class="px-4 pt-4">
    <h2 class="flex items-center gap-2 text-sm font-semibold">
      <BriefcaseIcon class="ui:text-primary size-4 shrink-0" />{$t('skills.team.readiness.title')}
    </h2>
    <p class="ui:text-muted-foreground mt-1 text-xs text-pretty">{$t('skills.team.readiness.hint')}</p>
  </header>
  <ul class="mt-2 px-2 pb-2">
    {#each rows as role (role.jobRoleId)}
      <li>
        <button
          type="button"
          class="ui:hover:bg-muted/60 group block w-full rounded-lg px-2 py-2 text-left text-sm"
          onclick={() => onselect(role.jobRoleId)}
        >
          <span class="flex items-center gap-2">
            <span class="min-w-0 flex-1 truncate font-medium">{role.name}</span>
            <span class="shrink-0 text-xs tabular-nums">
              {$t('skills.team.readiness.count', { ready: role.ready, total: role.total })}
            </span>
            <ChevronRightIcon class="ui:text-muted-foreground size-4 shrink-0 opacity-0 group-hover:opacity-100" />
          </span>
          <span class="ui:bg-muted mt-1.5 flex h-1.5 overflow-hidden rounded-full" aria-hidden="true">
            <span class="h-full bg-emerald-500" style="width: {(role.ready / role.total) * 100}%"></span>
            <span class="h-full bg-amber-400" style="width: {(role.unverified / role.total) * 100}%"></span>
          </span>
          {#if role.unverified}
            <span class="mt-1 block text-xs text-amber-600">
              {$t('skills.team.readiness.unverified', { count: role.unverified })}
            </span>
          {/if}
        </button>
      </li>
    {/each}
  </ul>
</section>
