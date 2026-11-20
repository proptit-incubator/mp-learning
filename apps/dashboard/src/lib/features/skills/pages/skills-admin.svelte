<script lang="ts">
  import * as DropdownMenu from '@cio/ui/base/dropdown-menu';
  import * as Page from '@cio/ui/base/page';
  import * as Table from '@cio/ui/base/table';
  import * as Select from '@cio/ui/base/select';
  import * as UnderlineTabs from '@cio/ui/custom/underline-tabs';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import { IconButton } from '@cio/ui/custom/icon-button';
  import EllipsisVerticalIcon from '@lucide/svelte/icons/ellipsis-vertical';
  import TargetIcon from '@lucide/svelte/icons/target';
  import BriefcaseIcon from '@lucide/svelte/icons/briefcase';

  import { DeleteModal } from '$features/ui';
  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { skillsApi } from '../api/skills.svelte';
  import { skillLevelKey } from '../utils/skill-levels';
  import type { JobRole, Skill } from '../utils/types';
  import JobRoleDialog from '../components/job-role-dialog.svelte';
  import RoleMembersDialog from '../components/role-members-dialog.svelte';
  import SkillFormDialog from '../components/skill-form-dialog.svelte';
  import SkillHeatmap from '../components/skill-heatmap.svelte';

  const ALL_ROLES = 'all';

  let activeTab = $state('library');
  let skillDialogOpen = $state(false);
  let editingSkill = $state<Skill | null>(null);
  let skillDialogKey = $state(0);
  let roleDialogOpen = $state(false);
  let editingRole = $state<JobRole | null>(null);
  let roleDialogKey = $state(0);
  let membersRole = $state<JobRole | null>(null);
  let membersOpen = $state(false);
  let deletingRole = $state<JobRole | null>(null);
  let deleteOpen = $state(false);
  let mapRole = $state(ALL_ROLES);
  let loadedOrgId = '';

  const activeSkills = $derived((skillsApi.skills ?? []).filter((skill) => skill.status === 'ACTIVE'));
  const skillNames = $derived(new Map((skillsApi.skills ?? []).map((skill) => [skill.id, skill.name])));
  const mapRoleLabel = $derived(
    mapRole === ALL_ROLES
      ? $t('skills.map.all_roles')
      : (skillsApi.roles?.find((role) => role.id === mapRole)?.name ?? $t('skills.map.all_roles'))
  );

  $effect(() => {
    const organizationId = $currentOrg.id;
    if (!organizationId || organizationId === loadedOrgId) return;

    loadedOrgId = organizationId;
    void skillsApi.listSkills(true);
    void skillsApi.listRoles();
  });

  $effect(() => {
    if (activeTab !== 'map' || !$currentOrg.id) return;

    void skillsApi.loadTeam(mapRole === ALL_ROLES ? {} : { jobRoleId: mapRole });
  });

  function openSkill(skill: Skill | null) {
    skillsApi.resetErrors();
    editingSkill = skill;
    skillDialogKey += 1;
    skillDialogOpen = true;
  }

  function openRole(role: JobRole | null) {
    skillsApi.resetErrors();
    editingRole = role;
    roleDialogKey += 1;
    roleDialogOpen = true;
  }

  function openMembers(role: JobRole) {
    membersRole = role;
    membersOpen = true;
  }

  async function confirmDeleteRole() {
    if (!deletingRole) return;

    const deleted = await skillsApi.deleteRole(deletingRole.id);
    if (!deleted) return;

    deleteOpen = false;
    deletingRole = null;
  }
</script>

<svelte:head>
  <title>{$t('skills.admin.title')}</title>
</svelte:head>

<Page.Root class="w-full">
  <Page.Header>
    <Page.HeaderContent>
      <Page.Title>{$t('skills.admin.title')}</Page.Title>
      <Page.Subtitle>{$t('skills.admin.subtitle')}</Page.Subtitle>
    </Page.HeaderContent>
    <Page.Action>
      {#if activeTab === 'roles'}
        <Button onclick={() => openRole(null)} testId="job-role-create">{$t('skills.roles.add')}</Button>
      {:else}
        <Button onclick={() => openSkill(null)} testId="skill-create">{$t('skills.library.add')}</Button>
      {/if}
    </Page.Action>
  </Page.Header>

  <Page.Body>
    {#snippet child()}
      <UnderlineTabs.Root bind:value={activeTab} class="min-w-0">
        <UnderlineTabs.List>
          <UnderlineTabs.Trigger value="library">{$t('skills.admin.tabs.library')}</UnderlineTabs.Trigger>
          <UnderlineTabs.Trigger value="roles">{$t('skills.admin.tabs.roles')}</UnderlineTabs.Trigger>
          <UnderlineTabs.Trigger value="map">{$t('skills.admin.tabs.map')}</UnderlineTabs.Trigger>
        </UnderlineTabs.List>

        <UnderlineTabs.Content value="library" class="mt-4">
          {#if skillsApi.skills === null}
            <Skeleton class="h-48 w-full rounded-md" />
          {:else if skillsApi.skills.length === 0}
            <Empty
              title={$t('skills.library.empty_title')}
              description={$t('skills.library.empty_description')}
              icon={TargetIcon}
              variant="page"
            >
              <Button onclick={() => openSkill(null)}>{$t('skills.library.add')}</Button>
            </Empty>
          {:else}
            <div class="rounded-md border">
              <Table.Root>
                <Table.Header>
                  <Table.Row>
                    <Table.Head>{$t('skills.library.table.skill')}</Table.Head>
                    <Table.Head>{$t('skills.library.table.category')}</Table.Head>
                    <Table.Head>{$t('skills.library.table.levels')}</Table.Head>
                    <Table.Head>{$t('skills.library.table.status')}</Table.Head>
                    <Table.Head class="text-right">{$t('skills.library.table.actions')}</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {#each skillsApi.skills as skill (skill.id)}
                    {@const described = skill.levelDescriptors.filter((text) => text.trim()).length}
                    <Table.Row class={skill.status === 'ARCHIVED' ? 'opacity-60' : ''}>
                      <Table.Cell>
                        <button type="button" class="text-left" onclick={() => openSkill(skill)}>
                          <span class="block font-medium hover:underline">{skill.name}</span>
                          {#if skill.description}
                            <span class="ui:text-muted-foreground block max-w-md truncate text-xs"
                              >{skill.description}</span
                            >
                          {/if}
                        </button>
                      </Table.Cell>
                      <Table.Cell>
                        {#if skill.category}<Badge variant="secondary">{skill.category}</Badge>{/if}
                      </Table.Cell>
                      <Table.Cell>
                        <span class={described < 4 ? 'text-amber-600' : ''}>{described}/4</span>
                      </Table.Cell>
                      <Table.Cell>
                        {$t(skill.status === 'ACTIVE' ? 'skills.library.active' : 'skills.library.archived')}
                      </Table.Cell>
                      <Table.Cell class="text-right">
                        <DropdownMenu.Root>
                          <DropdownMenu.Trigger>
                            {#snippet child({ props })}
                              <IconButton {...props} size="icon-sm" aria-label={$t('skills.library.table.actions')}>
                                <EllipsisVerticalIcon class="size-4" />
                              </IconButton>
                            {/snippet}
                          </DropdownMenu.Trigger>
                          <DropdownMenu.Content align="end">
                            <DropdownMenu.Item onclick={() => openSkill(skill)}>
                              {$t('skills.actions.edit')}
                            </DropdownMenu.Item>
                            <DropdownMenu.Item
                              onclick={() => skillsApi.setSkillArchived(skill.id, skill.status === 'ACTIVE')}
                            >
                              {$t(skill.status === 'ACTIVE' ? 'skills.library.archive' : 'skills.library.restore')}
                            </DropdownMenu.Item>
                          </DropdownMenu.Content>
                        </DropdownMenu.Root>
                      </Table.Cell>
                    </Table.Row>
                  {/each}
                </Table.Body>
              </Table.Root>
            </div>
          {/if}
        </UnderlineTabs.Content>

        <UnderlineTabs.Content value="roles" class="mt-4">
          {#if skillsApi.roles === null}
            <Skeleton class="h-48 w-full rounded-md" />
          {:else if skillsApi.roles.length === 0}
            <Empty
              title={$t('skills.roles.empty_title')}
              description={$t('skills.roles.empty_description')}
              icon={BriefcaseIcon}
              variant="page"
            >
              <Button onclick={() => openRole(null)}>{$t('skills.roles.add')}</Button>
            </Empty>
          {:else}
            <div class="grid gap-4 md:grid-cols-2">
              {#each skillsApi.roles as role (role.id)}
                <article class="flex flex-col rounded-lg border p-4">
                  <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                      <h3 class="truncate font-semibold">{role.name}</h3>
                      <p class="ui:text-muted-foreground text-xs">
                        {$t('skills.roles.counts', { skills: role.skills.length, employees: role.employeeCount })}
                      </p>
                    </div>
                    <DropdownMenu.Root>
                      <DropdownMenu.Trigger>
                        {#snippet child({ props })}
                          <IconButton {...props} size="icon-sm" aria-label={$t('skills.library.table.actions')}>
                            <EllipsisVerticalIcon class="size-4" />
                          </IconButton>
                        {/snippet}
                      </DropdownMenu.Trigger>
                      <DropdownMenu.Content align="end">
                        <DropdownMenu.Item onclick={() => openRole(role)}>{$t('skills.actions.edit')}</DropdownMenu.Item>
                        <DropdownMenu.Item onclick={() => openMembers(role)}>
                          {$t('skills.roles.manage_members')}
                        </DropdownMenu.Item>
                        <DropdownMenu.Separator />
                        <DropdownMenu.Item
                          variant="destructive"
                          onclick={() => {
                            deletingRole = role;
                            deleteOpen = true;
                          }}
                        >
                          {$t('skills.actions.delete')}
                        </DropdownMenu.Item>
                      </DropdownMenu.Content>
                    </DropdownMenu.Root>
                  </div>
                  {#if role.description}
                    <p class="ui:text-muted-foreground mt-2 line-clamp-2 text-sm">{role.description}</p>
                  {/if}
                  <ul class="mt-3 flex flex-wrap gap-1.5">
                    {#each role.skills as roleSkill (roleSkill.skillId)}
                      <li class="ui:bg-muted rounded-md px-2 py-0.5 text-xs">
                        {skillNames.get(roleSkill.skillId) ?? '—'} · {$t(skillLevelKey(roleSkill.targetLevel))}
                      </li>
                    {/each}
                  </ul>
                  <div class="mt-auto pt-4">
                    <Button variant="outline" size="sm" onclick={() => openMembers(role)}>
                      {$t('skills.roles.manage_members')}
                    </Button>
                  </div>
                </article>
              {/each}
            </div>
          {/if}
        </UnderlineTabs.Content>

        <UnderlineTabs.Content value="map" class="mt-4">
          <div class="mb-4 flex flex-wrap items-center gap-3">
            <Select.Root type="single" bind:value={mapRole}>
              <Select.Trigger class="w-64">{mapRoleLabel}</Select.Trigger>
              <Select.Content>
                <Select.Item value={ALL_ROLES}>{$t('skills.map.all_roles')}</Select.Item>
                {#each skillsApi.roles ?? [] as role (role.id)}
                  <Select.Item value={role.id}>{role.name}</Select.Item>
                {/each}
              </Select.Content>
            </Select.Root>
            <p class="ui:text-muted-foreground text-sm">{$t('skills.map.hint')}</p>
          </div>
          {#if skillsApi.isLoadingTeam && !skillsApi.team}
            <Skeleton class="h-64 w-full rounded-md" />
          {:else if !skillsApi.team || skillsApi.team.columns.length === 0}
            <Empty title={$t('skills.map.empty_title')} description={$t('skills.map.empty_description')} icon={TargetIcon} />
          {:else}
            <SkillHeatmap team={skillsApi.team} memberHref={(profileId) => `/lms/skills/${profileId}`} />
          {/if}
        </UnderlineTabs.Content>
      </UnderlineTabs.Root>
    {/snippet}
  </Page.Body>
</Page.Root>

{#key skillDialogKey}
  <SkillFormDialog bind:open={skillDialogOpen} skill={editingSkill} />
{/key}
{#key roleDialogKey}
  <JobRoleDialog bind:open={roleDialogOpen} role={editingRole} skills={activeSkills} />
{/key}
{#if membersRole}
  {#key membersRole.id}
    <RoleMembersDialog bind:open={membersOpen} role={membersRole} />
  {/key}
{/if}
<DeleteModal bind:open={deleteOpen} isLoading={skillsApi.isSaving} onDelete={confirmDeleteRole} />
