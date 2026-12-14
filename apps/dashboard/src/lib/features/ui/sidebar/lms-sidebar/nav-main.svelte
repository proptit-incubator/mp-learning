<script lang="ts">
  import { currentOrg } from '$lib/utils/store/org';
  import * as Sidebar from '@cio/ui/base/sidebar';
  import { t } from '$lib/utils/functions/translations';
  import { page } from '$app/state';
  import { getLmsNavigationGroups } from '$features/ui/navigation/lms-navigation';
  import { employeesApi } from '$features/employees/api/employees.svelte';
  import { untrack } from 'svelte';
  import UsersRoundIcon from '@lucide/svelte/icons/users-round';
  import ChartColumnIcon from '@lucide/svelte/icons/chart-column';
  import ScrollTextIcon from '@lucide/svelte/icons/scroll-text';
  import RadarIcon from '@lucide/svelte/icons/radar';

  $effect(() => {
    const orgId = $currentOrg.id;
    if (!orgId) return;

    untrack(() => {
      void employeesApi.loadAccess(orgId);
    });
  });

  const access = $derived(employeesApi.access);
  const canSeeEmployees = $derived(
    Boolean(access && (access.canManagePeople || access.canAssignTraining || access.isManager))
  );
  const canSeeLearningReport = $derived(Boolean(access && (access.canViewOrgReports || access.isManager)));
  const learningReportTitle = $derived(
    access?.isManager && !access.canViewOrgReports ? 'learning_analytics.my_team_title' : 'learning_analytics.title'
  );

  const groups = $derived(getLmsNavigationGroups($currentOrg, $t, page.url.pathname));
</script>

{#each groups as group (group.labelKey)}
  <Sidebar.Group class="py-1!">
    {#if group.labelKey}
      <Sidebar.GroupLabel>{$t(group.labelKey)}</Sidebar.GroupLabel>
    {/if}
    <Sidebar.Menu class="gap-0.5">
      {#each group.items as item (item.path)}
        <Sidebar.MenuItem>
          <Sidebar.MenuButton tooltipContent={item.title} isActive={item.isActive}>
            {#snippet child({ props })}
              <a href={item.url} {...props}>
                {#if item.icon}
                  {@const Icon = item.icon}
                  <Icon size={17} strokeWidth={1.75} class="custom" />
                {/if}
                <span>{item.title}</span>
              </a>
            {/snippet}
          </Sidebar.MenuButton>
        </Sidebar.MenuItem>
      {/each}
    </Sidebar.Menu>
  </Sidebar.Group>
{/each}

{#if canSeeEmployees || canSeeLearningReport}
  <Sidebar.Group class="py-1!">
    <Sidebar.GroupLabel>{$t('lms_navigation.group_management')}</Sidebar.GroupLabel>
    <Sidebar.Menu class="gap-0.5">
      {#if canSeeEmployees}
        <Sidebar.MenuItem>
          <Sidebar.MenuButton tooltipContent={$t('employees.title')} isActive={page.url.pathname === '/lms/employees'}>
            {#snippet child({ props })}
              <a href="/lms/employees" {...props} data-testid="employee-navigation"
                ><UsersRoundIcon size={17} /><span>{$t('employees.title')}</span></a
              >
            {/snippet}
          </Sidebar.MenuButton>
        </Sidebar.MenuItem>
      {/if}
      {#if canSeeLearningReport}
        <Sidebar.MenuItem>
          <Sidebar.MenuButton
            tooltipContent={$t('skills.team.title')}
            isActive={page.url.pathname.startsWith('/lms/skills/') &&
              page.url.pathname !== '/lms/skills/' &&
              !page.url.pathname.startsWith('/lms/skills/roles') &&
              !page.url.pathname.startsWith('/lms/skills/library')}
          >
            {#snippet child({ props })}
              <a href="/lms/skills/team" {...props} data-testid="team-skills-navigation"
                ><RadarIcon size={17} /><span>{$t('skills.team.title')}</span></a
              >
            {/snippet}
          </Sidebar.MenuButton>
        </Sidebar.MenuItem>
        <Sidebar.MenuItem>
          <Sidebar.MenuButton
            tooltipContent={$t(learningReportTitle)}
            isActive={page.url.pathname === '/lms/analytics'}
          >
            {#snippet child({ props })}
              <a href="/lms/analytics" {...props} data-testid="learning-report-navigation"
                ><ChartColumnIcon size={17} /><span>{$t(learningReportTitle)}</span></a
              >
            {/snippet}
          </Sidebar.MenuButton>
        </Sidebar.MenuItem>
        <Sidebar.MenuItem>
          <Sidebar.MenuButton
            tooltipContent={$t('certificate_register.title')}
            isActive={page.url.pathname === '/lms/certificate-register'}
          >
            {#snippet child({ props })}
              <a href="/lms/certificate-register" {...props} data-testid="certificate-register-navigation"
                ><ScrollTextIcon size={17} /><span>{$t('certificate_register.title')}</span></a
              >
            {/snippet}
          </Sidebar.MenuButton>
        </Sidebar.MenuItem>
      {/if}
    </Sidebar.Menu>
  </Sidebar.Group>
{/if}
