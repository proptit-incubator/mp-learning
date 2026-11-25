<script lang="ts">
  import * as Page from '@cio/ui/base/page';
  import * as Select from '@cio/ui/base/select';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import UsersRoundIcon from '@lucide/svelte/icons/users-round';

  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { skillsApi } from '../api/skills.svelte';
  import RoleReadiness from '../components/role-readiness.svelte';
  import SkillHeatmap from '../components/skill-heatmap.svelte';
  import TeamActions from '../components/team-actions.svelte';

  const ALL_ROLES = 'all';

  let jobRoleId = $state(ALL_ROLES);

  const roleLabel = $derived(
    jobRoleId === ALL_ROLES
      ? $t('skills.map.all_roles')
      : (skillsApi.team?.jobRoles.find((role) => role.id === jobRoleId)?.name ?? $t('skills.map.all_roles'))
  );

  $effect(() => {
    if (!$currentOrg.id) return;

    void skillsApi.loadTeam(jobRoleId === ALL_ROLES ? {} : { jobRoleId });
  });
</script>

<svelte:head>
  <title>{$t('skills.team.title')}</title>
</svelte:head>

<Page.Root class="w-full">
  <Page.Header>
    <Page.HeaderContent>
      <Page.Title>{$t('skills.team.title')}</Page.Title>
      <Page.Subtitle>
        {$t(skillsApi.team?.scope === 'organization' ? 'skills.team.subtitle_org' : 'skills.team.subtitle_reports')}
      </Page.Subtitle>
    </Page.HeaderContent>
  </Page.Header>
  <Page.Body>
    {#snippet child()}
      <div class="mb-4 flex flex-wrap items-center gap-3">
        <Select.Root type="single" bind:value={jobRoleId}>
          <Select.Trigger class="w-64">{roleLabel}</Select.Trigger>
          <Select.Content>
            <Select.Item value={ALL_ROLES}>{$t('skills.map.all_roles')}</Select.Item>
            {#each skillsApi.team?.jobRoles ?? [] as role (role.id)}
              <Select.Item value={role.id}>{role.name}</Select.Item>
            {/each}
          </Select.Content>
        </Select.Root>
        <p class="ui:text-muted-foreground text-sm">{$t('skills.team.hint')}</p>
      </div>

      {#if skillsApi.isLoadingTeam && !skillsApi.team}
        <Skeleton class="h-64 w-full rounded-md" />
      {:else if !skillsApi.team || skillsApi.team.members.length === 0}
        <Empty title={$t('skills.team.empty_title')} description={$t('skills.team.empty_description')} icon={UsersRoundIcon} />
      {:else if skillsApi.team.columns.length === 0}
        <Empty title={$t('skills.map.empty_title')} description={$t('skills.map.empty_description')} icon={UsersRoundIcon} />
      {:else}
        {#if jobRoleId === ALL_ROLES && skillsApi.team.readiness.length > 1}
          <RoleReadiness readiness={skillsApi.team.readiness} onselect={(selectedId) => (jobRoleId = selectedId)} />
        {/if}
        <TeamActions actions={skillsApi.team.actions} />
        <SkillHeatmap team={skillsApi.team} memberHref={(profileId) => `/lms/skills/${profileId}`} />
      {/if}
    {/snippet}
  </Page.Body>
</Page.Root>
