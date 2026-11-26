<script lang="ts">
  import type { TeamSkills } from '../utils/types';
  import RoleReadiness from './role-readiness.svelte';
  import SkillHeatmap from './skill-heatmap.svelte';
  import TeamActions from './team-actions.svelte';
  import TeamOverview from './team-overview.svelte';

  interface Props {
    team: TeamSkills;
    showReadiness: boolean;
    onSelectRole: (jobRoleId: string) => void;
    /** Where a member's name links to; omitted names are plain text. */
    memberHref?: (profileId: string) => string;
  }

  let { team, showReadiness, onSelectRole, memberHref }: Props = $props();

  const hasInsights = $derived(
    showReadiness || team.actions.weakSkills.length > 0 || team.actions.unreviewedCalls.length > 0
  );
</script>

<div class="space-y-4" data-testid="team-skills-board">
  <TeamOverview {team} />

  {#if hasInsights}
    <div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))] gap-4" data-testid="team-insights">
      {#if showReadiness}
        <RoleReadiness readiness={team.readiness} onselect={onSelectRole} />
      {/if}
      <TeamActions actions={team.actions} columns={team.columns} />
    </div>
  {/if}

  <SkillHeatmap {team} {memberHref} />
</div>
