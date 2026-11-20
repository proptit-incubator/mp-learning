<script lang="ts">
  import { t } from '$lib/utils/functions/translations';
  import type { TeamSkills } from '../utils/types';
  import { SKILL_TONE_CLASS, skillGapTone } from '../utils/skill-levels';
  import SkillLevelBadge from './skill-level-badge.svelte';

  interface Props {
    team: TeamSkills;
    /** Where a row links to; omitted rows are plain text. */
    memberHref?: (profileId: string) => string;
  }

  let { team, memberHref }: Props = $props();

  const columnSummary = $derived(
    team.columns.map((column) => {
      const withTarget = team.members.filter((member) => member.cells[column.id]?.targetLevel);
      const met = withTarget.filter(
        (member) => skillGapTone(member.cells[column.id].level, member.cells[column.id].targetLevel) === 'met'
      );

      return { id: column.id, met: met.length, total: withTarget.length };
    })
  );
</script>

<div class="overflow-x-auto rounded-md border">
  <table class="w-full border-collapse text-sm">
    <thead>
      <tr class="ui:bg-muted/50">
        <th class="ui:bg-muted/50 sticky left-0 z-10 min-w-48 px-3 py-2 text-left font-medium">
          {$t('skills.team.employee')}
        </th>
        {#each team.columns as column (column.id)}
          <th class="min-w-28 px-2 py-2 text-left align-bottom text-xs font-medium" title={column.description}>
            <span class="block">{column.name}</span>
            {#if column.category}
              <span class="ui:text-muted-foreground block font-normal">{column.category}</span>
            {/if}
          </th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each team.members as member (member.profileId)}
        <tr class="border-t">
          <td class="ui:bg-background sticky left-0 z-10 px-3 py-2">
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
        </tr>
      {/each}
    </tbody>
    <tfoot>
      <tr class="ui:bg-muted/30 border-t">
        <td class="ui:bg-muted/30 sticky left-0 z-10 px-3 py-2 text-xs font-medium">{$t('skills.team.met_target')}</td>
        {#each columnSummary as summary (summary.id)}
          <td class="px-2 py-2 text-xs tabular-nums">
            {summary.total ? `${summary.met}/${summary.total}` : '—'}
          </td>
        {/each}
      </tr>
    </tfoot>
  </table>
</div>

<div class="ui:text-muted-foreground mt-3 flex flex-wrap items-center gap-3 text-xs">
  <span class="inline-flex items-center gap-1"
    ><span class="size-3 rounded {SKILL_TONE_CLASS.met}"></span>{$t('skills.team.legend.met')}</span
  >
  <span class="inline-flex items-center gap-1"
    ><span class="size-3 rounded {SKILL_TONE_CLASS.close}"></span>{$t('skills.team.legend.close')}</span
  >
  <span class="inline-flex items-center gap-1"
    ><span class="size-3 rounded {SKILL_TONE_CLASS.far}"></span>{$t('skills.team.legend.far')}</span
  >
  <span class="inline-flex items-center gap-1"
    ><span class="size-3 rounded {SKILL_TONE_CLASS.none}"></span>{$t('skills.team.legend.none')}</span
  >
  <span>{$t('skills.team.legend.format')}</span>
</div>
