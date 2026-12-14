<script lang="ts">
  import { t } from '$lib/utils/functions/translations';
  import type { TeamSkillMember, TeamSkills } from '../utils/types';
  import { SKILL_TONE_CLASS, skillGapTone, skillLevelKey, type SkillGapTone } from '../utils/skill-levels';
  import { groupColumnsByCategory, groupMembersByRole, summarizeSkillColumns } from '../utils/team-skills-utils';
  import SkillIcon from './skill-icon.svelte';

  interface Props {
    team: TeamSkills;
    /** Where a row links to; omitted rows are plain text. */
    memberHref?: (profileId: string) => string;
  }

  const LEGEND_TONES: SkillGapTone[] = ['met', 'close', 'far', 'none'];
  const LEADING_COLUMNS = 2;

  let { team, memberHref }: Props = $props();

  const columnSummary = $derived(summarizeSkillColumns(team));
  const categories = $derived(groupColumnsByCategory(team));
  const groups = $derived(groupMembersByRole(team));
  const isGrouped = $derived(groups.length > 1);

  function levelName(level: number | null): string {
    return level === null ? $t('skills.levels.none') : $t(skillLevelKey(level));
  }

  function cellTitle(cell: TeamSkillMember['cells'][string]): string {
    if (cell.targetLevel === null) return `${levelName(cell.level)} · ${$t('skills.team.matrix.not_required')}`;

    return $t('skills.level_with_target', { level: levelName(cell.level), target: levelName(cell.targetLevel) });
  }
</script>

<section class="ui:bg-card overflow-hidden rounded-xl border" data-testid="skill-heatmap">
  <header class="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b px-4 py-3">
    <div class="min-w-0">
      <h2 class="text-sm font-semibold">{$t('skills.team.matrix.title')}</h2>
      <p class="ui:text-muted-foreground mt-0.5 text-xs text-pretty">{$t('skills.team.matrix.hint')}</p>
    </div>
    <ul
      class="ui:text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs"
      data-testid="skill-heatmap-legend"
    >
      {#each LEGEND_TONES as tone (tone)}
        <li class="inline-flex items-center gap-1.5">
          <span class="size-3 rounded {SKILL_TONE_CLASS[tone]}"></span>{$t(`skills.team.legend.${tone}`)}
        </li>
      {/each}
      <li class="inline-flex items-center gap-1.5">
        <span class="size-3 rounded border border-dashed"></span>{$t('skills.team.legend.not_required')}
      </li>
    </ul>
  </header>

  <div class="max-w-full overflow-x-auto">
    <table class="w-full border-separate border-spacing-0 text-sm">
      <thead>
        <tr>
          <th
            rowspan="2"
            class="ui:bg-card sticky left-0 z-10 w-52 min-w-44 border-b px-4 py-2.5 text-left align-bottom text-xs font-medium"
          >
            {$t('skills.team.employee')}
          </th>
          <th rowspan="2" class="w-28 min-w-24 border-b px-2 py-2.5 text-left align-bottom text-xs font-medium">
            {$t('skills.team.met_target')}
          </th>
          {#each categories as group, index (index)}
            <th
              colspan={group.span}
              class="ui:text-muted-foreground border-l px-2 pt-2.5 pb-1 text-left align-bottom text-[11px] leading-4 font-semibold"
            >
              <span class="line-clamp-2" title={group.categoryName ?? ''}
                >{group.categoryName ?? $t('skills.library.no_category')}</span
              >
            </th>
          {/each}
        </tr>
        <tr>
          {#each columnSummary as column, index (column.id)}
            {@const startsCategory = index === 0 || team.columns[index].categoryId !== team.columns[index - 1].categoryId}
            <th
              class="w-24 min-w-[5.5rem] border-b px-2 pt-1 pb-2.5 text-left align-bottom text-xs font-medium {startsCategory
                ? 'border-l'
                : ''}"
              title={team.columns[index].description}
            >
              <SkillIcon icon={column.icon} size={15} class="mb-1" />
              <span class="line-clamp-3" title={column.name}>{column.name}</span>
              <span class="ui:bg-muted mt-2 block h-1 overflow-hidden rounded-full" aria-hidden="true">
                <span
                  class="block h-full bg-emerald-500"
                  style="width: {column.total ? (column.met / column.total) * 100 : 0}%"
                ></span>
              </span>
              <span class="ui:text-muted-foreground mt-1 block font-normal tabular-nums">
                {column.total ? $t('skills.team.column_met', { met: column.met, total: column.total }) : '—'}
              </span>
            </th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each groups as group (group.jobRoleId ?? '')}
          {#if isGrouped}
            <tr data-testid="skill-heatmap-group">
              <th
                colspan={team.columns.length + LEADING_COLUMNS}
                class="ui:bg-muted/50 border-b px-4 py-1.5 text-left text-xs font-semibold"
              >
                <span class="sticky left-4 inline-flex items-center gap-2">
                  {group.name ?? $t('skills.team.no_role')}
                  <span class="ui:text-muted-foreground font-normal">
                    {$t('skills.team.matrix.people', { count: group.rows.length })}{group.judged
                      ? ` · ${$t('skills.team.readiness.count', { ready: group.ready, total: group.judged })}`
                      : ''}
                  </span>
                </span>
              </th>
            </tr>
          {/if}
          {#each group.rows as { member, stats } (member.profileId)}
            <tr class="ui:group">
              <td
                class="ui:bg-card ui:group-hover:bg-linear-to-r ui:group-hover:from-muted/40 ui:group-hover:to-muted/40 sticky left-0 z-10 border-b px-4 py-2.5"
              >
                {#if memberHref}
                  <a href={memberHref(member.profileId)} class="font-medium hover:underline">{member.fullname}</a>
                {:else}
                  <span class="font-medium">{member.fullname}</span>
                {/if}
                {#if !isGrouped}
                  <span class="ui:text-muted-foreground block text-xs"
                    >{member.jobRoleName ?? $t('skills.team.no_role')}</span
                  >
                {/if}
              </td>
              <td class="ui:group-hover:bg-muted/40 border-b px-2 py-2.5 text-xs tabular-nums">
                {#if stats.total}
                  <span class="flex items-center gap-2">
                    <span class="ui:bg-muted block h-1.5 w-10 overflow-hidden rounded-full" aria-hidden="true">
                      <span class="block h-full bg-emerald-500" style="width: {(stats.met / stats.total) * 100}%"
                      ></span>
                    </span>
                    <span
                      class={stats.met === stats.total ? 'font-semibold text-emerald-700 dark:text-emerald-300' : ''}
                    >
                      {stats.met}/{stats.total}
                    </span>
                  </span>
                  {#if member.readiness === 'READY' || member.readiness === 'UNVERIFIED'}
                    <span
                      class="mt-1 block text-[11px] font-medium {member.readiness === 'READY'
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
              {#each team.columns as column, index (column.id)}
                {@const cell = member.cells[column.id]}
                {@const startsCategory = index === 0 || column.categoryId !== team.columns[index - 1].categoryId}
                <td class="ui:group-hover:bg-muted/40 border-b px-2 py-2.5 {startsCategory ? 'border-l' : ''}">
                  {#if cell?.targetLevel}
                    <span
                      class="inline-flex w-12 items-baseline justify-center rounded-md py-1 text-xs font-semibold tabular-nums {SKILL_TONE_CLASS[
                        skillGapTone(cell.level, cell.targetLevel)
                      ]}"
                      title={cellTitle(cell)}
                    >
                      {cell.level ?? '–'}<span class="font-normal opacity-70">/{cell.targetLevel}</span>
                    </span>
                  {:else if cell?.level}
                    <span
                      class="ui:text-muted-foreground inline-flex w-12 justify-center rounded-md border border-dashed py-1 text-xs tabular-nums"
                      title={cellTitle(cell)}
                    >
                      {cell.level}
                    </span>
                  {/if}
                </td>
              {/each}
            </tr>
          {/each}
        {/each}
      </tbody>
    </table>
  </div>

  <p class="ui:text-muted-foreground px-4 py-2.5 text-xs">{$t('skills.team.legend.format')}</p>
</section>
