<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { Badge } from '@cio/ui/base/badge';
  import * as Page from '@cio/ui/base/page';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import * as UnderlineTabs from '@cio/ui/custom/underline-tabs';
  import TargetIcon from '@lucide/svelte/icons/target';

  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { skillsApi } from '../api/skills.svelte';
  import RoleListPanel from '../components/role-list-panel.svelte';
  import SkillProfileView from '../components/skill-profile-view.svelte';
  import TargetRoleDialog from '../components/target-role-dialog.svelte';

  const TABS = ['skills', 'roles'] as const;
  type Tab = (typeof TABS)[number];

  const TAB_TITLE_KEY: Record<Tab, string> = {
    skills: 'skills.my.title',
    roles: 'skills.journey.list.title'
  };
  const TAB_SUBTITLE_KEY: Record<Tab, string> = {
    skills: 'skills.my.subtitle',
    roles: 'skills.journey.list.subtitle'
  };

  let loaded = $state(false);
  let loadedOrgId = '';
  let targetOpen = $state(false);
  let targetRoleId = $state<string | null>(null);

  $effect(() => {
    const organizationId = $currentOrg.id;
    if (!organizationId || organizationId === loadedOrgId) return;

    loadedOrgId = organizationId;
    void reload();
  });

  async function reload() {
    await skillsApi.loadMyProfile();
    loaded = true;
  }

  function pickTarget(jobRoleId: string | null) {
    targetRoleId = jobRoleId;
    targetOpen = true;
  }

  function selectTab(next: string) {
    const url = new URL(page.url);
    url.searchParams.set('tab', next);
    void goto(url, { noScroll: true, keepFocus: true });
  }

  const profile = $derived(skillsApi.myProfile);
  const requestedTab = $derived(page.url.searchParams.get('tab'));
  const focusSkillId = $derived(page.url.searchParams.get('skill'));
  const tab = $derived<Tab>(TABS.find((candidate) => candidate === requestedTab) ?? 'skills');
  const tabCount = $derived<Record<Tab, number | null>>({
    skills: profile?.skills.length ?? null,
    roles: profile?.rolePaths.length ?? null
  });
</script>

<svelte:head>
  <title>{$t('lms_navigation.skills')} · MP Learning</title>
</svelte:head>

<Page.Root class="w-full">
  <Page.Header>
    <Page.HeaderContent>
      <Page.Title>{$t('lms_navigation.skills')}</Page.Title>
      <Page.Subtitle>{$t(TAB_SUBTITLE_KEY[tab])}</Page.Subtitle>
    </Page.HeaderContent>
  </Page.Header>
  <Page.Body>
    {#snippet child()}
      <UnderlineTabs.Root value={tab} onValueChange={selectTab}>
        <UnderlineTabs.List>
          {#each TABS as candidate (candidate)}
            <UnderlineTabs.Trigger value={candidate} data-testid={`skills-tab-${candidate}`}>
              {$t(TAB_TITLE_KEY[candidate])}
              {#if tabCount[candidate] !== null}
                <Badge variant="outline">{tabCount[candidate]}</Badge>
              {/if}
            </UnderlineTabs.Trigger>
          {/each}
        </UnderlineTabs.List>

        <div class="pt-5">
          {#if !loaded}
            <Skeleton class="h-64 w-full rounded-2xl" />
          {:else if !profile}
            <Empty
              title={$t('skills.my.unavailable_title')}
              description={$t('skills.my.unavailable_description')}
              icon={TargetIcon}
            />
          {:else if tab === 'roles'}
            <RoleListPanel {profile} onPickTarget={pickTarget} />
          {:else}
            <SkillProfileView
              {profile}
              showRolePaths={false}
              {focusSkillId}
              onPickTarget={() => pickTarget(profile.jobRole?.id ?? null)}
              onChanged={reload}
            />
          {/if}
        </div>
      </UnderlineTabs.Root>
    {/snippet}
  </Page.Body>
</Page.Root>

{#if profile}
  <TargetRoleDialog bind:open={targetOpen} bind:selectedId={targetRoleId} {profile} onSaved={reload} />
{/if}
