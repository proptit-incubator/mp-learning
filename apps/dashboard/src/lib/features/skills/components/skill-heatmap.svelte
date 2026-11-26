<script lang="ts">
  import { t } from '$lib/utils/functions/translations';
  import { Button } from '@cio/ui/base/button';
  import * as Field from '@cio/ui/base/field';
  import { Input } from '@cio/ui/base/input';
  import * as Select from '@cio/ui/base/select';
  import { foldVietnamese } from '@cio/utils/functions/vietnamese';
  import type { TeamSkillMember, TeamSkills } from '../utils/types';
  import { SKILL_TONE_CLASS, skillGapTone } from '../utils/skill-levels';
  import SkillIcon from './skill-icon.svelte';
  import SkillLevelBadge from './skill-level-badge.svelte';

  interface Props {
    team: TeamSkills;
    roleLabel?: string;
    /** Where a row links to; omitted rows are plain text. */
    memberHref?: (profileId: string) => string;
  }

  let { team, roleLabel, memberHref }: Props = $props();

  const ALL_SKILLS = 'all';
  const statuses = ['all', 'below_target', 'unassessed', 'meets_target'] as const;
  let selectedSkillId = $state(
    typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches ? ALL_SKILLS : ''
  );
  let statusFilter = $state('all');
  let search = $state('');

  const selectedColumn = $derived(
    team.columns.find((column) => column.id === selectedSkillId) ??
      team.columns.find((column) =>
        team.members.some((member) => member.isDirectReport && member.cells[column.id]?.targetLevel != null)
      ) ??
      team.columns[0]
  );
  const showMatrix = $derived(team.scope !== 'reports' || selectedSkillId === ALL_SKILLS);

  function cellStatus(cell: TeamSkillMember['cells'][string] | undefined) {
    if (cell?.targetLevel == null) return 'no_target';
    if (cell.level === null) return 'unassessed';

    return skillGapTone(cell.level, cell.targetLevel) === 'met' ? 'meets_target' : 'below_target';
  }

  function resetFilters() {
    statusFilter = 'all';
    search = '';
  }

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
  const directRows = $derived(rows.filter(({ member }) => member.isDirectReport));
  const focusedRows = $derived.by(() => {
    const column = selectedColumn;
    if (!column) return [];

    const query = foldVietnamese(search.trim());
    return directRows
      .map(({ member }) => {
        const cell = member.cells[column.id];
        const status = cellStatus(cell);

        return { member, cell, status };
      })
      .filter(
        ({ member, status }) =>
          (statusFilter === 'all' || statusFilter === status) &&
          (!query || foldVietnamese(member.fullname).includes(query))
      );
  });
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

{#if roleLabel}
  <div>
    <h2 class="text-base font-semibold break-words">{$t('skills.team.overview.scope', { role: roleLabel })}</h2>
    <p class="ui:text-muted-foreground text-sm">
      {$t(team.scope === 'reports' ? 'skills.team.overview.scope_reports' : 'skills.team.overview.scope_org')}
    </p>
  </div>
{/if}
<dl class="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="skill-overview">
  <div class="ui:bg-card min-w-0 rounded-xl border px-4 py-3">
    <dt class="ui:text-muted-foreground text-xs">{$t('skills.team.overview.ready')}</dt>
    <dd class="mt-1 text-2xl font-semibold tabular-nums">
      {overview.ready}<span class="ui:text-muted-foreground text-base font-normal">/{overview.people}</span>
    </dd>
    <dd class="ui:text-muted-foreground text-xs">{$t('skills.team.overview.ready_hint')}</dd>
  </div>
  <div class="ui:bg-card min-w-0 rounded-xl border px-4 py-3">
    <dt class="ui:text-muted-foreground text-xs">{$t('skills.team.overview.met_rate')}</dt>
    <dd class="mt-1 text-2xl font-semibold tabular-nums">{overview.metRate}%</dd>
    <dd class="ui:bg-muted mt-1.5 h-1.5 overflow-hidden rounded-full">
      <span class="block h-full bg-emerald-500" style="width: {overview.metRate}%"></span>
    </dd>
  </div>
  <div class="ui:bg-card min-w-0 rounded-xl border px-4 py-3">
    <dt class="ui:text-muted-foreground text-xs">{$t('skills.team.overview.rated_rate')}</dt>
    <dd class="mt-1 text-2xl font-semibold tabular-nums">{overview.ratedRate}%</dd>
    <dd class="ui:text-muted-foreground text-xs">{$t('skills.team.overview.rated_hint')}</dd>
  </div>
  <div class="ui:bg-card min-w-0 rounded-xl border px-4 py-3">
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

{#if team.scope === 'reports'}
  <section
    class="ui:bg-card min-w-0 rounded-xl border p-4"
    data-testid="team-skill-focus"
    aria-labelledby="team-skill-focus-title"
  >
    <div class="mb-4">
      <h2 id="team-skill-focus-title" class="text-base font-semibold">{$t('skills.team.focus.title')}</h2>
      <p class="ui:text-muted-foreground mt-1 text-sm break-words">
        {$t(showMatrix ? 'skills.team.focus.matrix_scope' : 'skills.team.focus.scope', {
          role: roleLabel ?? $t('skills.map.all_roles')
        })}
      </p>
    </div>
    <div class="grid min-w-0 gap-3 md:grid-cols-3">
      <Field.Field class="min-w-0">
        <Field.Label for="team-skill-focus-skill">{$t('skills.team.focus.skill')}</Field.Label>
        <Select.Root
          type="single"
          value={showMatrix ? ALL_SKILLS : (selectedColumn?.id ?? '')}
          onValueChange={(value) => (selectedSkillId = value)}
        >
          <Select.Trigger
            id="team-skill-focus-skill"
            class="w-full max-w-full"
            aria-label={$t('skills.team.focus.skill')}
            data-testid="team-skill-focus-skill"
          >
            {showMatrix ? $t('skills.team.focus.matrix') : (selectedColumn?.name ?? '')}
          </Select.Trigger>
          <Select.Content class="max-w-[90vw]">
            {#each team.columns as column (column.id)}
              <Select.Item value={column.id} label={column.name}
                ><span class="min-w-0 break-words">{column.name}</span></Select.Item
              >
            {/each}
            <Select.Item
              value={ALL_SKILLS}
              label={$t('skills.team.focus.matrix')}
              data-testid="team-skill-focus-matrix-option">{$t('skills.team.focus.matrix')}</Select.Item
            >
          </Select.Content>
        </Select.Root>
      </Field.Field>
      {#if !showMatrix}
        <Field.Field class="min-w-0">
          <Field.Label for="team-skill-focus-status">{$t('skills.team.focus.status')}</Field.Label>
          <Select.Root type="single" bind:value={statusFilter}>
            <Select.Trigger
              id="team-skill-focus-status"
              class="w-full max-w-full"
              aria-label={$t('skills.team.focus.status')}
              data-testid="team-skill-focus-status"
            >
              {$t(`skills.team.focus.${statusFilter}`)}
            </Select.Trigger>
            <Select.Content>
              {#each statuses as status (status)}
                <Select.Item
                  value={status}
                  label={$t(`skills.team.focus.${status}`)}
                  data-testid={`team-skill-status-${status}`}>{$t(`skills.team.focus.${status}`)}</Select.Item
                >
              {/each}
            </Select.Content>
          </Select.Root>
        </Field.Field>
        <Field.Field class="min-w-0">
          <Field.Label for="team-skill-focus-search">{$t('skills.team.focus.search')}</Field.Label>
          <Input id="team-skill-focus-search" data-testid="team-skill-focus-search" bind:value={search} type="search" />
        </Field.Field>
      {/if}
    </div>
    {#if !showMatrix}
      <p class="ui:text-muted-foreground mt-3 text-xs">{$t('skills.team.focus.status_hint')}</p>
      <div class="my-3 flex flex-wrap items-center justify-between gap-2">
        <p role="status" class="ui:text-muted-foreground text-sm">
          {$t('skills.team.focus.count', { count: focusedRows.length, total: directRows.length })}
        </p>
        <Button
          size="sm"
          variant="outline"
          onclick={resetFilters}
          disabled={statusFilter === 'all' && !search}
          testId="team-skill-focus-reset"
        >
          {$t('skills.team.focus.reset')}
        </Button>
      </div>
      {#if focusedRows.length}
        <ul class="divide-y rounded-lg border" aria-label={$t('skills.team.focus.title')}>
          {#each focusedRows as { member, cell, status } (member.profileId)}
            <li
              class="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 p-3"
              data-testid="team-skill-focus-row"
            >
              <div class="min-w-0 flex-1 basis-40">
                {#if memberHref}
                  <a href={memberHref(member.profileId)} class="font-medium break-words hover:underline"
                    >{member.fullname}</a
                  >
                {:else}
                  <span class="font-medium break-words">{member.fullname}</span>
                {/if}
                <span class="ui:text-muted-foreground block text-xs break-words"
                  >{member.jobRoleName ?? $t('skills.team.no_role')}</span
                >
              </div>
              <div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                <span class="text-sm">{$t(`skills.team.focus.${status}`)}</span>
                <span class="ui:text-muted-foreground inline-flex items-center gap-1.5 text-xs">
                  {$t('skills.team.focus.current_target')}
                  {#if cell?.targetLevel != null}
                    <SkillLevelBadge level={cell.level} targetLevel={cell.targetLevel} compact />
                  {:else}
                    <span class="tabular-nums">{cell?.level ?? '–'}/–</span>
                  {/if}
                </span>
              </div>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="ui:text-muted-foreground rounded-lg border p-4 text-sm" data-testid="team-skill-focus-empty">
          {$t('skills.team.focus.empty')}
        </p>
      {/if}
    {/if}
  </section>
{/if}

{#if showMatrix}
  <div class="ui:bg-card max-w-full min-w-0 overflow-x-auto rounded-xl border" data-testid="team-skill-matrix">
    <table class="w-full border-collapse text-sm">
      <thead>
        <tr class="border-b">
          <th
            class="ui:bg-card sticky left-0 z-10 w-64 min-w-56 px-4 py-2.5 text-left align-bottom text-xs font-medium"
          >
            {$t('skills.team.employee')}
          </th>
          {#each columnSummary as column, index (column.id)}
            <th
              class="w-32 min-w-28 px-2 py-2.5 text-left align-bottom text-xs font-medium"
              title={team.columns[index].description}
            >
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
              <span class="ui:text-muted-foreground block text-xs"
                >{member.jobRoleName ?? $t('skills.team.no_role')}</span
              >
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
{:else}
  <p class="ui:text-muted-foreground text-xs">{$t('skills.team.legend.format')}</p>
{/if}
