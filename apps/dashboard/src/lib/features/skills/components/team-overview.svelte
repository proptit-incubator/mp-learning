<script lang="ts">
  import { t } from '$lib/utils/functions/translations';
  import { summarizeTeam } from '../utils/team-skills-utils';
  import type { TeamSkills } from '../utils/types';
  import SkillIcon from './skill-icon.svelte';

  interface Props {
    team: TeamSkills;
  }

  let { team }: Props = $props();

  const overview = $derived(summarizeTeam(team));
</script>

{#snippet bar(rate: number, fill: string)}
  <dd class="ui:bg-muted mt-3 h-1.5 overflow-hidden rounded-full" aria-hidden="true">
    <span class="block h-full rounded-full {fill}" style="width: {rate}%"></span>
  </dd>
{/snippet}

<dl class="grid grid-cols-2 gap-3 xl:grid-cols-4" data-testid="skill-overview">
  <div class="ui:bg-card rounded-xl border p-4">
    <dt class="ui:text-muted-foreground text-xs font-medium">{$t('skills.team.overview.ready')}</dt>
    <dd class="mt-1.5 text-2xl leading-8 font-semibold tabular-nums">
      {overview.ready}<span class="ui:text-muted-foreground text-base font-normal">/{overview.people}</span>
    </dd>
    {@render bar(overview.readyRate, 'bg-emerald-500')}
    <dd class="ui:text-muted-foreground mt-2 text-xs text-pretty">{$t('skills.team.overview.ready_hint')}</dd>
  </div>

  <div class="ui:bg-card rounded-xl border p-4">
    <dt class="ui:text-muted-foreground text-xs font-medium">{$t('skills.team.overview.met_rate')}</dt>
    <dd class="mt-1.5 text-2xl leading-8 font-semibold tabular-nums">{overview.metRate}%</dd>
    {@render bar(overview.metRate, 'bg-emerald-500')}
    <dd class="ui:text-muted-foreground mt-2 text-xs text-pretty">
      {$t('skills.team.overview.met_hint', { met: overview.metCells, total: overview.cells })}
    </dd>
  </div>

  <div class="ui:bg-card rounded-xl border p-4">
    <dt class="ui:text-muted-foreground text-xs font-medium">{$t('skills.team.overview.rated_rate')}</dt>
    <dd class="mt-1.5 text-2xl leading-8 font-semibold tabular-nums">{overview.ratedRate}%</dd>
    {@render bar(overview.ratedRate, 'ui:bg-primary')}
    <dd class="ui:text-muted-foreground mt-2 text-xs text-pretty">
      {$t('skills.team.overview.rated_hint', { rated: overview.ratedCells, total: overview.cells })}
    </dd>
  </div>

  <div class="ui:bg-card rounded-xl border p-4">
    <dt class="ui:text-muted-foreground text-xs font-medium">{$t('skills.team.overview.weakest')}</dt>
    {#if overview.weakest}
      <dd class="mt-1.5 flex h-8 items-center gap-2 text-sm leading-4 font-semibold" title={overview.weakest.name}>
        <SkillIcon icon={overview.weakest.icon} size={18} class="shrink-0" />
        <span class="line-clamp-2">{overview.weakest.name}</span>
      </dd>
      {@render bar((overview.weakest.met / overview.weakest.total) * 100, 'bg-emerald-500')}
      <dd class="ui:text-muted-foreground mt-2 text-xs text-pretty">
        {$t('skills.team.overview.weakest_hint', { met: overview.weakest.met, total: overview.weakest.total })}
      </dd>
    {:else}
      <dd class="mt-1.5 flex h-8 items-center text-base font-semibold">—</dd>
      {@render bar(100, 'bg-emerald-500')}
      <dd class="ui:text-muted-foreground mt-2 text-xs text-pretty">{$t('skills.team.overview.no_weakest')}</dd>
    {/if}
  </div>
</dl>
