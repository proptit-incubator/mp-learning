<script lang="ts">
  import { t } from '$lib/utils/functions/translations';
  import type { TeamSkillMember, TeamSkills } from '../utils/types';
  import { SKILL_TONE_CLASS, skillGapTone } from '../utils/skill-levels';
  import SkillIcon from './skill-icon.svelte';
  import SkillLevelBadge from './skill-level-badge.svelte';

  interface Props {
    team: TeamSkills;
    /** Where a row links to; omitted rows are plain text. */
    memberHref?: (profileId: string) => string;
  }

  let { team, memberHref }: Props = $props();

  function memberStats(member: TeamSkillMember) {
    const targeted = team.columns.filter((column) => member.cells[column.id]?.targetLevel);
    const met = targeted.filter(
      (column) => skillGapTone(member.cells[column.id].level, member.cells[column.id].targetLevel) === 'met'
    );

    return { met: met.length, total: targeted.length };
  }

  const rows = $derived(
    team.members
      .map((member) => ({ member, stats: memberStats(member) }))
      .sort(
        (a, b) =>
          a.stats.met / (a.stats.total || 1) - b.stats.met / (b.stats.total || 1) ||
          a.member.fullname.localeCompare(b.member.fullname, 'vi')
      )
  );
  const columnSummary = $derived(
    team.columns.map((column) => {
      const withTarget = team.members.filter((member) => member.cells[column.id]?.targetLevel);
      const met = withTarget.filter(
        (member) => skillGapTone(member.cells[column.id].level, member.cells[column.id].targetLevel) === 'met'
      );

      return { id: column.id, name: column.name, met: met.length, total: withTarget.length };
    })
  );
  const overview = $derived.by(() => {
    const judged = team.members.filter((member) => member.readiness !== null);
    const ready = judged.filter((member) => member.readiness === 'READY').length;
    const cells = columnSummary.reduce((sum, column) => sum + column.total, 0);
    const metCells = columnSummary.reduce((sum, column) => sum + column.met, 0);
    const rated = team.members.reduce(
      (sum, member) => sum + team.columns.filter((column) => member.cells[column.id]?.level != null).length,
      0
    );
    const [weakest] = columnSummary
      .filter((column) => column.total > 0)
      .sort((a, b) => a.met / a.total - b.met / b.total);

    return {
      people: judged.length,
      ready,
      metRate: cells ? Math.round((metCells / cells) * 100) : 0,
      ratedRate: cells ? Math.round((rated / cells) * 100) : 0,
      weakest: weakest && weakest.met < weakest.total ? weakest : null
    };
  });
</script>

<dl class="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="skill-overview">
  <div class="ui:bg-card rounded-xl border px-4 py-3">
    <dt class="ui:text-muted-foreground text-xs">{$t('skills.team.overview.ready')}</dt>
    <dd class="mt-1 text-2xl font-semibold tabular-nums">
      {overview.ready}<span class="ui:text-muted-foreground text-base font-normal">/{overview.people}</span>
    </dd>
    <dd class="ui:text-muted-foreground text-xs">{$t('skills.team.overview.ready_hint')}</dd>
  </div>
  <div class="ui:bg-card rounded-xl border px-4 py-3">
    <dt class="ui:text-muted-foreground text-xs">{$t('skills.team.overview.met_rate')}</dt>
    <dd class="mt-1 text-2xl font-semibold tabular-nums">{overview.metRate}%</dd>
    <dd class="ui:bg-muted mt-1.5 h-1.5 overflow-hidden rounded-full">
      <span class="block h-full bg-emerald-500" style="width: {overview.metRate}%"></span>
    </dd>
  </div>
  <div class="ui:bg-card rounded-xl border px-4 py-3">
    <dt class="ui:text-muted-foreground text-xs">{$t('skills.team.overview.rated_rate')}</dt>
    <dd class="mt-1 text-2xl font-semibold tabular-nums">{overview.ratedRate}%</dd>
    <dd class="ui:text-muted-foreground text-xs">{$t('skills.team.overview.rated_hint')}</dd>
  </div>
  <div class="ui:bg-card rounded-xl border px-4 py-3">
    <dt class="ui:text-muted-foreground text-xs">{$t('skills.team.overview.weakest')}</dt>
    {#if overview.weakest}
      <dd class="mt-1 truncate text-base font-semibold" title={overview.weakest.name}>{overview.weakest.name}</dd>
      <dd class="ui:text-muted-foreground text-xs">
        {$t('skills.team.overview.weakest_hint', { met: overview.weakest.met, total: overview.weakest.total })}
      </dd>
    {:else}
      <dd class="ui:text-muted-foreground mt-1 text-sm">{$t('skills.team.overview.no_weakest')}</dd>
    {/if}
  </div>
</dl>

<div class="ui:bg-card max-w-full overflow-x-auto rounded-xl border">
  <table class="w-full border-collapse text-sm">
    <thead>
      <tr class="border-b">
        <th class="ui:bg-card sticky left-0 z-10 w-64 min-w-56 px-4 py-2.5 text-left align-bottom text-xs font-medium">
          {$t('skills.team.employee')}
        </th>
        {#each columnSummary as column, index (column.id)}
          <th class="w-32 min-w-28 px-2 py-2.5 text-left align-bottom text-xs font-medium" title={team.columns[index].description}>
            <SkillIcon icon={team.columns[index].icon} size={15} class="mb-1" />
            <span class="line-clamp-2">{column.name}</span>
            <span class="ui:bg-muted mt-1.5 block h-1 overflow-hidden rounded-full">
              <span
                class="block h-full bg-emerald-500"
                style="width: {column.total ? (column.met / column.total) * 100 : 0}%"
              ></span>
            </span>
            <span class="ui:text-muted-foreground mt-0.5 block font-normal tabular-nums">
              {column.total ? $t('skills.team.column_met', { met: column.met, total: column.total }) : '—'}
            </span>
          </th>
        {/each}
        <th class="px-4 py-2.5 text-right align-bottom text-xs font-medium whitespace-nowrap">
          {$t('skills.team.met_target')}
        </th>
      </tr>
    </thead>
    <tbody>
      {#each rows as { member, stats } (member.profileId)}
        <tr class="ui:hover:bg-muted/40 border-b last:border-b-0">
          <td class="ui:bg-card sticky left-0 z-10 px-4 py-2">
            {#if memberHref}
              <a href={memberHref(member.profileId)} class="font-medium hover:underline">{member.fullname}</a>
            {:else}
              <span class="font-medium">{member.fullname}</span>
            {/if}
            <span class="ui:text-muted-foreground block text-xs">{member.jobRoleName ?? $t('skills.team.no_role')}</span>
          </td>
          {#each team.columns as column (column.id)}
            {@const cell = member.cells[column.id]}
            <td class="px-2 py-2">
              {#if cell?.targetLevel || cell?.level}
                <SkillLevelBadge level={cell.level} targetLevel={cell.targetLevel} compact />
              {:else}
                <span class="ui:text-muted-foreground text-xs">·</span>
              {/if}
            </td>
          {/each}
          <td class="px-4 py-2 text-right text-xs tabular-nums">
            {#if stats.total}
              <span class={stats.met === stats.total ? 'font-medium text-emerald-700 dark:text-emerald-300' : ''}>
                {stats.met}/{stats.total}
              </span>
              {#if member.readiness === 'READY' || member.readiness === 'UNVERIFIED'}
                <span
                  class="mt-0.5 block text-[11px] {member.readiness === 'READY'
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-amber-600'}"
                >
                  {$t(`skills.team.readiness.status.${member.readiness}`)}
                </span>
              {/if}
            {:else}
              <span class="ui:text-muted-foreground">—</span>
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<div class="ui:text-muted-foreground mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
  <span class="inline-flex items-center gap-1.5"
    ><span class="size-3 rounded {SKILL_TONE_CLASS.met}"></span>{$t('skills.team.legend.met')}</span
  >
  <span class="inline-flex items-center gap-1.5"
    ><span class="size-3 rounded {SKILL_TONE_CLASS.close}"></span>{$t('skills.team.legend.close')}</span
  >
  <span class="inline-flex items-center gap-1.5"
    ><span class="size-3 rounded {SKILL_TONE_CLASS.far}"></span>{$t('skills.team.legend.far')}</span
  >
  <span class="inline-flex items-center gap-1.5"
    ><span class="size-3 rounded {SKILL_TONE_CLASS.none}"></span>{$t('skills.team.legend.none')}</span
  >
  <span>{$t('skills.team.legend.format')}</span>
</div>
