<script lang="ts">
  import { t } from '$lib/utils/functions/translations';
  import type { TeamSkills } from '../utils/types';

  interface Props {
    readiness: TeamSkills['readiness'];
    onselect: (jobRoleId: string) => void;
  }

  let { readiness, onselect }: Props = $props();

  const rows = $derived([...readiness].sort((a, b) => a.ready / a.total - b.ready / b.total));
</script>

<section class="ui:bg-card mb-4 rounded-xl border" data-testid="role-readiness">
  <header class="px-4 pt-3">
    <h2 class="text-sm font-semibold">{$t('skills.team.readiness.title')}</h2>
    <p class="ui:text-muted-foreground text-xs">{$t('skills.team.readiness.hint')}</p>
  </header>
  <ul class="mt-2 divide-y">
    {#each rows as role (role.jobRoleId)}
      <li>
        <button
          type="button"
          class="ui:hover:bg-muted/40 flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-left text-sm"
          onclick={() => onselect(role.jobRoleId)}
        >
          <span class="min-w-0 flex-1 basis-48 truncate font-medium">{role.name}</span>
          <span class="ui:bg-muted flex h-1.5 w-40 overflow-hidden rounded-full">
            <span class="h-full bg-emerald-500" style="width: {(role.ready / role.total) * 100}%"></span>
            <span class="h-full bg-amber-400" style="width: {(role.unverified / role.total) * 100}%"></span>
          </span>
          <span class="w-28 text-right tabular-nums">
            {$t('skills.team.readiness.count', { ready: role.ready, total: role.total })}
          </span>
          <span class="w-36 text-right text-xs {role.unverified ? 'text-amber-600' : 'ui:text-muted-foreground'}">
            {role.unverified ? $t('skills.team.readiness.unverified', { count: role.unverified }) : ''}
          </span>
        </button>
      </li>
    {/each}
  </ul>
</section>
