<script lang="ts">
  import * as DropdownMenu from '@cio/ui/base/dropdown-menu';
  import * as Page from '@cio/ui/base/page';
  import * as Select from '@cio/ui/base/select';
  import * as UnderlineTabs from '@cio/ui/custom/underline-tabs';
  import { Button } from '@cio/ui/base/button';
  import { Input } from '@cio/ui/base/input';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import { IconButton } from '@cio/ui/custom/icon-button';
  import { foldVietnamese } from '@cio/utils/functions/vietnamese';
  import BriefcaseIcon from '@lucide/svelte/icons/briefcase';
  import EllipsisVerticalIcon from '@lucide/svelte/icons/ellipsis-vertical';
  import SearchIcon from '@lucide/svelte/icons/search';
  import TargetIcon from '@lucide/svelte/icons/target';
  import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
  import UsersRoundIcon from '@lucide/svelte/icons/users-round';

  import { DeleteModal } from '$features/ui';
  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { practiceApi } from '$features/practice/api/practice.svelte';
  import { skillsApi } from '../api/skills.svelte';
  import type { JobRole, Skill, TeamSkills } from '../utils/types';
  import JobRoleDialog from '../components/job-role-dialog.svelte';
  import JobRoleFacts from '../components/job-role-facts.svelte';
  import JobRoleImage from '../components/job-role-image.svelte';
  import RoleMembersDialog from '../components/role-members-dialog.svelte';
  import RoleReadiness from '../components/role-readiness.svelte';
  import SkillDetailDialog from '../components/skill-detail-dialog.svelte';
  import SkillFormDialog from '../components/skill-form-dialog.svelte';
  import SkillHeatmap from '../components/skill-heatmap.svelte';
  import SkillIcon from '../components/skill-icon.svelte';
  import SkillLevelMeter from '../components/skill-level-meter.svelte';
  import TeamActions from '../components/team-actions.svelte';

  interface SkillUsage {
    roles: { name: string; targetLevel: number; isCore: boolean }[];
    scenarioTitles: string[];
  }

  const ALL_ROLES = 'all';
  const UNUSED: SkillUsage = { roles: [], scenarioTitles: [] };

  let activeTab = $state('library');
  let search = $state('');
  let showArchived = $state(false);
  let skillDialogOpen = $state(false);
  let editingSkill = $state<Skill | null>(null);
  let skillDialogKey = $state(0);
  let viewingSkill = $state<Skill | null>(null);
  let detailOpen = $state(false);
  let roleDialogOpen = $state(false);
  let editingRole = $state<JobRole | null>(null);
  let roleDialogKey = $state(0);
  let membersRole = $state<JobRole | null>(null);
  let membersOpen = $state(false);
  let deletingRole = $state<JobRole | null>(null);
  let deleteOpen = $state(false);
  let mapRole = $state(ALL_ROLES);
  let loadedScope = $state.raw<{ organizationId: string; roleId: string; actions: TeamSkills['actions'] } | null>(null);
  let loadedOrgId = '';

  const allSkills = $derived(skillsApi.skills ?? []);
  const activeSkills = $derived(allSkills.filter((skill) => skill.status === 'ACTIVE'));
  const archivedCount = $derived(allSkills.filter((skill) => skill.status === 'ARCHIVED').length);
  const skillById = $derived(new Map(allSkills.map((skill) => [skill.id, skill])));
  const usage = $derived.by(() => {
    const counts = new Map<string, SkillUsage>();
    const entryOf = (skillId: string) => {
      const entry = counts.get(skillId) ?? { roles: [], scenarioTitles: [] };
      counts.set(skillId, entry);

      return entry;
    };
    for (const role of skillsApi.roles ?? []) {
      for (const roleSkill of role.skills) {
        entryOf(roleSkill.skillId).roles.push({
          name: role.name,
          targetLevel: roleSkill.targetLevel,
          isCore: roleSkill.isCore
        });
      }
    }
    for (const scenario of practiceApi.managedScenarios ?? []) {
      if (!scenario.isPublished) continue;
      for (const skillId of scenario.skillIds) entryOf(skillId).scenarioTitles.push(scenario.title);
    }

    return counts;
  });
  const groups = $derived.by(() => {
    const term = foldVietnamese(search.trim());
    const visible = allSkills.filter(
      (skill) =>
        (showArchived || skill.status !== 'ARCHIVED') &&
        (!term || foldVietnamese([skill.name, skill.category, skill.description, ...(skill.aliases ?? [])].join(' ')).includes(term))
    );
    const byCategory = new Map<string, Skill[]>();
    for (const skill of visible) {
      byCategory.set(skill.category, [...(byCategory.get(skill.category) ?? []), skill]);
    }

    return [...byCategory].map(([category, skills]) => ({ category, skills }));
  });
  const categories = $derived([...new Set(allSkills.map((skill) => skill.category).filter(Boolean))]);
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
    void practiceApi.listManagedScenarios();
  });

  $effect(() => {
    loadedScope = null;
    if (activeTab !== 'map' || !$currentOrg.id) return;

    const organizationId = $currentOrg.id;
    const roleId = mapRole;
    let active = true;
    void skillsApi.loadTeam(roleId === ALL_ROLES ? {} : { jobRoleId: roleId }).then(() => {
      if (!active || skillsApi.isLoadingTeam || skillsApi.teamOrgId !== organizationId || !skillsApi.team) return;

      loadedScope = { organizationId, roleId, actions: skillsApi.team.actions };
    });

    return () => {
      active = false;
    };
  });

  function isScopeCurrent(actions: TeamSkills['actions']) {
    return (
      activeTab === 'map' &&
      loadedScope?.organizationId === $currentOrg.id &&
      loadedScope.roleId === mapRole &&
      loadedScope.actions === actions &&
      skillsApi.teamOrgId === $currentOrg.id &&
      skillsApi.team?.actions === actions &&
      !skillsApi.isLoadingTeam
    );
  }

  function openSkill(skill: Skill | null) {
    skillsApi.resetErrors();
    editingSkill = skill;
    skillDialogKey += 1;
    skillDialogOpen = true;
  }

  function viewSkill(skill: Skill) {
    viewingSkill = skill;
    detailOpen = true;
  }

  function editViewedSkill() {
    detailOpen = false;
    openSkill(viewingSkill);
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
      {:else if activeTab === 'library'}
        <Button onclick={() => openSkill(null)} testId="skill-create">{$t('skills.library.add')}</Button>
      {/if}
    </Page.Action>
  </Page.Header>

  <Page.Body>
    {#snippet child()}
      <UnderlineTabs.Root bind:value={activeTab} class="min-w-0">
        <UnderlineTabs.List>
          <UnderlineTabs.Trigger value="library">
            {$t('skills.admin.tabs.library')}
            <span class="ui:text-muted-foreground ml-1 text-xs tabular-nums">{activeSkills.length}</span>
          </UnderlineTabs.Trigger>
          <UnderlineTabs.Trigger value="roles">
            {$t('skills.admin.tabs.roles')}
            <span class="ui:text-muted-foreground ml-1 text-xs tabular-nums">{skillsApi.roles?.length ?? 0}</span>
          </UnderlineTabs.Trigger>
          <UnderlineTabs.Trigger value="map">{$t('skills.admin.tabs.map')}</UnderlineTabs.Trigger>
        </UnderlineTabs.List>

        <UnderlineTabs.Content value="library" class="mt-4">
          {#if skillsApi.skills === null}
            <Skeleton class="h-48 w-full rounded-md" />
          {:else if allSkills.length === 0}
            <Empty
              title={$t('skills.library.empty_title')}
              description={$t('skills.library.empty_description')}
              icon={TargetIcon}
              variant="page"
            >
              <Button onclick={() => openSkill(null)}>{$t('skills.library.add')}</Button>
            </Empty>
          {:else}
            <div class="mb-4 flex flex-wrap items-center gap-3">
              <div class="relative w-full max-w-xs">
                <SearchIcon
                  size={15}
                  class="ui:text-muted-foreground pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
                />
                <Input bind:value={search} placeholder={$t('skills.picker.search')} class="h-9" style="padding-left: 2.25rem" />
              </div>
              {#if archivedCount}
                <label class="ui:text-muted-foreground flex items-center gap-2 text-sm">
                  <input type="checkbox" bind:checked={showArchived} />
                  {$t('skills.library.show_archived', { count: archivedCount })}
                </label>
              {/if}
            </div>

            {#each groups as group (group.category)}
              <section class="mb-5">
                <h2 class="ui:text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase">
                  {group.category || $t('skills.library.no_category')} · {group.skills.length}
                </h2>
                <ul class="ui:bg-card divide-y overflow-hidden rounded-xl border">
                  {#each group.skills as skill (skill.id)}
                    {@const described = skill.levelDescriptors.filter((text) => text.trim()).length}
                    {@const used = usage.get(skill.id) ?? UNUSED}
                    <li
                      class="ui:hover:bg-muted/40 flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 {skill.status ===
                      'ARCHIVED'
                        ? 'opacity-60'
                        : ''}"
                    >
                      <SkillIcon icon={skill.icon} size={18} badge />
                      <button type="button" class="min-w-0 flex-1 basis-72 text-left" onclick={() => viewSkill(skill)}>
                        <span class="block font-medium hover:underline">
                          {skill.name}
                          {#if skill.status === 'DRAFT'}
                            <span class="ui:bg-muted ml-1 rounded px-1.5 py-0.5 text-[11px] font-normal">{$t('learning_coach.skill_draft')}</span>
                          {/if}
                          {#if skill.status === 'ARCHIVED'}
                            <span class="ui:bg-muted ml-1 rounded px-1.5 py-0.5 text-[11px] font-normal"
                              >{$t('skills.library.archived')}</span
                            >
                          {/if}
                        </span>
                        {#if skill.description}
                          <span class="ui:text-muted-foreground line-clamp-1 text-xs">{skill.description}</span>
                        {/if}
                      </button>
                      <div class="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                        {#if described < 4}
                          <span class="inline-flex items-center gap-1 text-amber-600">
                            <TriangleAlertIcon size={13} />{$t('skills.library.levels_missing', { count: 4 - described })}
                          </span>
                        {/if}
                        <span class={used.roles.length ? '' : 'ui:text-muted-foreground'}>
                          {$t('skills.library.used_roles', { count: used.roles.length })}
                        </span>
                        {#if used.scenarioTitles.length}
                          <span>{$t('skills.library.used_scenarios', { count: used.scenarioTitles.length })}</span>
                        {:else if skill.status === 'ACTIVE'}
                          <span class="inline-flex items-center gap-1 text-amber-600">
                            <TriangleAlertIcon size={13} />{$t('skills.library.no_scenarios')}
                          </span>
                        {/if}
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
                          <DropdownMenu.Item onclick={() => viewSkill(skill)}>
                            {$t('skills.library.detail.view')}
                          </DropdownMenu.Item>
                          <DropdownMenu.Item onclick={() => openSkill(skill)}>{$t('skills.actions.edit')}</DropdownMenu.Item>
                          <DropdownMenu.Item
                            disabled={skill.status === 'DRAFT' && described < 4}
                            onclick={() => skillsApi.setSkillArchived(skill.id, skill.status === 'ACTIVE')}
                          >
                            {$t(skill.status === 'DRAFT' ? 'learning_coach.publish_skill' : skill.status === 'ACTIVE' ? 'skills.library.archive' : 'skills.library.restore')}
                          </DropdownMenu.Item>
                        </DropdownMenu.Content>
                      </DropdownMenu.Root>
                    </li>
                  {/each}
                </ul>
              </section>
            {:else}
              <p class="ui:text-muted-foreground rounded-xl border border-dashed px-4 py-8 text-center text-sm">
                {$t('skills.library.no_results')}
              </p>
            {/each}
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
            <div class="grid gap-4 lg:grid-cols-2">
              {#each skillsApi.roles as role (role.id)}
                <article class="ui:bg-card flex flex-col rounded-2xl border p-5">
                  <div class="flex items-start justify-between gap-2">
                    <div class="flex min-w-0 items-start gap-3">
                      <JobRoleImage imageUrl={role.imageUrl} size={52} />
                      <div class="min-w-0">
                        <h3 class="truncate text-base font-semibold">{role.name}</h3>
                        {#if role.description}
                          <p class="ui:text-muted-foreground mt-0.5 line-clamp-2 text-sm">{role.description}</p>
                        {/if}
                        <div class="mt-2">
                          <JobRoleFacts
                            salaryMin={role.salaryMin}
                            salaryMax={role.salaryMax}
                            jdFileKey={role.jdFileKey}
                            jdFileName={role.jdFileName}
                          />
                        </div>
                      </div>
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

                  {#if role.skills.length}
                    <ul class="mt-4 space-y-2">
                      {#each role.skills as roleSkill (roleSkill.skillId)}
                        <li class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
                          <span class="flex min-w-0 flex-1 basis-48 items-center gap-2">
                            <SkillIcon icon={skillById.get(roleSkill.skillId)?.icon} />
                            <span class="truncate">{skillById.get(roleSkill.skillId)?.name ?? '—'}</span>
                            {#if roleSkill.isCore}
                              <span class="ui:text-muted-foreground shrink-0 text-xs">· {$t('skills.profile.core')}</span>
                            {/if}
                          </span>
                          <SkillLevelMeter level={roleSkill.targetLevel} />
                        </li>
                      {/each}
                    </ul>
                  {:else}
                    <p class="mt-4 inline-flex items-center gap-1.5 text-sm text-amber-600">
                      <TriangleAlertIcon size={14} />{$t('skills.roles.no_skills')}
                    </p>
                  {/if}

                  <div class="flex-1"></div>
                  <div class="mt-5 flex flex-wrap items-center justify-between gap-2 border-t pt-4">
                    <span
                      class="inline-flex items-center gap-1.5 text-sm {role.employeeCount ? '' : 'text-amber-600'}"
                    >
                      <UsersRoundIcon size={15} />
                      {$t('skills.roles.employee_count', { count: role.employeeCount })}
                    </span>
                    <span class="flex gap-2">
                      <Button variant="outline" size="sm" onclick={() => openRole(role)}>
                        {$t('skills.roles.edit_skills')}
                      </Button>
                      <Button size="sm" variant={role.employeeCount ? 'outline' : 'default'} onclick={() => openMembers(role)}>
                        {$t('skills.roles.manage_members')}
                      </Button>
                    </span>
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
            <p class="ui:text-muted-foreground text-sm">{$t('skills.team.hint')}</p>
          </div>
          {#if skillsApi.isLoadingTeam && !skillsApi.team}
            <Skeleton class="h-64 w-full rounded-md" />
          {:else if !skillsApi.team || skillsApi.team.columns.length === 0}
            <Empty title={$t('skills.map.empty_title')} description={$t('skills.map.empty_description')} icon={TargetIcon} />
          {:else}
            {#if mapRole === ALL_ROLES && skillsApi.team.readiness.length}
              <RoleReadiness readiness={skillsApi.team.readiness} onselect={(jobRoleId) => (mapRole = jobRoleId)} />
            {/if}
            {#if isScopeCurrent(skillsApi.team.actions)}
              {#key skillsApi.team.actions}
                <TeamActions actions={skillsApi.team.actions} members={skillsApi.team.members} {isScopeCurrent} />
              {/key}
            {/if}
            <SkillHeatmap team={skillsApi.team} memberHref={(profileId) => `/lms/skills/${profileId}`} />
          {/if}
        </UnderlineTabs.Content>
      </UnderlineTabs.Root>
    {/snippet}
  </Page.Body>
</Page.Root>

{#key skillDialogKey}
  <SkillFormDialog bind:open={skillDialogOpen} skill={editingSkill} {categories} />
{/key}
{#if viewingSkill}
  {@const viewed = usage.get(viewingSkill.id) ?? UNUSED}
  <SkillDetailDialog
    bind:open={detailOpen}
    skill={viewingSkill}
    roles={viewed.roles}
    scenarioTitles={viewed.scenarioTitles}
    onedit={editViewedSkill}
  />
{/if}
{#key roleDialogKey}
  <JobRoleDialog bind:open={roleDialogOpen} role={editingRole} skills={activeSkills} />
{/key}
{#if membersRole}
  {#key membersRole.id}
    <RoleMembersDialog bind:open={membersOpen} role={membersRole} />
  {/key}
{/if}
<DeleteModal bind:open={deleteOpen} isLoading={skillsApi.isSaving} onDelete={confirmDeleteRole} />
