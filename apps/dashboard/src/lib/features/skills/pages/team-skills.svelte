<script lang="ts">
  import * as Page from '@cio/ui/base/page';
  import * as Select from '@cio/ui/base/select';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import UsersRoundIcon from '@lucide/svelte/icons/users-round';

  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { skillsApi } from '../api/skills.svelte';
  import { employeesApi } from '$features/employees/api/employees.svelte';
  import type { TeamSkills } from '../utils/types';
  import RoleReadiness from '../components/role-readiness.svelte';
  import SkillHeatmap from '../components/skill-heatmap.svelte';
  import TeamActions from '../components/team-actions.svelte';
  import TeamLearningPaths from '../components/team-learning-paths.svelte';
  import TeamPracticeFollowUp from '../components/team-practice-follow-up.svelte';

  const ALL_ROLES = 'all';

  let jobRoleId = $state(ALL_ROLES);
  let followUpRefresh = $state(0);
  let loadedScope = $state.raw<{ organizationId: string; roleId: string; team: TeamSkills | null } | null>(null);
  let requestedOrgId = '';

  const currentOrgId = $derived($currentOrg.id);
  const scopeLoaded = $derived(loadedScope?.organizationId === currentOrgId && loadedScope.roleId === jobRoleId);
  const team = $derived(scopeLoaded ? (loadedScope?.team ?? null) : null);
  const roles = $derived(skillsApi.teamOrgId === currentOrgId ? (skillsApi.team?.jobRoles ?? []) : []);

  const roleLabel = $derived(
    jobRoleId === ALL_ROLES
      ? $t('skills.map.all_roles')
      : (roles.find((role) => role.id === jobRoleId)?.name ?? $t('skills.map.all_roles'))
  );

  $effect(() => {
    const organizationId = currentOrgId;
    const roleId = jobRoleId;
    loadedScope = null;
    if (requestedOrgId !== organizationId) {
      requestedOrgId = organizationId;
      if (roleId !== ALL_ROLES) {
        jobRoleId = ALL_ROLES;
        return;
      }
    }
    if (!organizationId) return;

    let active = true;
    void skillsApi.loadTeam(roleId === ALL_ROLES ? {} : { jobRoleId: roleId }).then((result) => {
      if (!active) return;

      loadedScope = { organizationId, roleId, team: result };
    });

    return () => {
      active = false;
    };
  });

  function isScopeCurrent(actions: TeamSkills['actions']) {
    return (
      team?.actions === actions &&
      skillsApi.teamOrgId === currentOrgId &&
      skillsApi.team?.actions === actions &&
      !skillsApi.isLoadingTeam
    );
  }
</script>

<svelte:head>
  <title>{$t('skills.team.title')}</title>
</svelte:head>

<Page.Root class="w-full min-w-0">
  <Page.Header>
    <Page.HeaderContent>
      <Page.Title>{$t('skills.team.title')}</Page.Title>
      <Page.Subtitle>
        {#if team}
          {$t(team.scope === 'organization' ? 'skills.team.subtitle_org' : 'skills.team.subtitle_reports')}
        {/if}
      </Page.Subtitle>
    </Page.HeaderContent>
  </Page.Header>
  <Page.Body>
    {#snippet child()}
      {#if $currentOrg.id && skillsApi.teamOrgId === $currentOrg.id && skillsApi.team?.scope === 'reports'}
        {#key $currentOrg.id}<TeamLearningPaths />{/key}
      {/if}
      <div class="mb-4 flex flex-wrap items-center gap-3">
        <Select.Root type="single" bind:value={jobRoleId}>
          <Select.Trigger
            class="w-64 max-w-full"
            aria-label={$t('skills.team.focus.role')}
            data-testid="team-skills-role">{roleLabel}</Select.Trigger
          >
          <Select.Content>
            <Select.Item value={ALL_ROLES}>{$t('skills.map.all_roles')}</Select.Item>
            {#each roles as role (role.id)}
              <Select.Item value={role.id}>{role.name}</Select.Item>
            {/each}
          </Select.Content>
        </Select.Root>
        <p class="ui:text-muted-foreground text-sm">{$t('skills.team.hint')}</p>
      </div>

      {#if !scopeLoaded}
        <Skeleton class="h-64 w-full rounded-md" />
      {:else if !team || team.members.length === 0}
        <Empty
          title={$t('skills.team.empty_title')}
          description={$t('skills.team.empty_description')}
          icon={UsersRoundIcon}
        />
      {:else if team.columns.length === 0}
        <Empty
          title={$t('skills.map.empty_title')}
          description={$t('skills.map.empty_description')}
          icon={UsersRoundIcon}
        />
      {:else}
        {#if jobRoleId === ALL_ROLES && team.readiness.length > 1}
          <RoleReadiness readiness={team.readiness} onselect={(selectedId) => (jobRoleId = selectedId)} />
        {/if}
        {#if isScopeCurrent(team.actions)}
          {#key team.actions}
            <TeamActions
              actions={team.actions}
              members={team.members}
              {isScopeCurrent}
              onAssigned={() => (followUpRefresh += 1)}
            />
          {/key}
        {/if}
      {/if}
      {#if $currentOrg.id && (employeesApi.access?.isManager || (skillsApi.teamOrgId === $currentOrg.id && skillsApi.team?.scope === 'reports'))}
        {#key $currentOrg.id}
          <TeamPracticeFollowUp refreshVersion={followUpRefresh} />
        {/key}
      {/if}
      {#if team && team.members.length && team.columns.length}
        {#key loadedScope}
          <SkillHeatmap {team} {roleLabel} memberHref={(profileId) => `/lms/skills/${profileId}`} />
        {/key}
      {/if}
    {/snippet}
  </Page.Body>
</Page.Root>
