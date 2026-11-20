<script lang="ts">
  import * as Page from '@cio/ui/base/page';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import TargetIcon from '@lucide/svelte/icons/target';

  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { skillsApi } from '../api/skills.svelte';
  import SkillProfileView from '../components/skill-profile-view.svelte';

  let loaded = $state(false);
  let loadedOrgId = '';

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
</script>

<svelte:head>
  <title>{$t('skills.my.title')}</title>
</svelte:head>

<Page.Root class="w-full">
  <Page.Header>
    <Page.HeaderContent>
      <Page.Title>{$t('skills.my.title')}</Page.Title>
      <Page.Subtitle>{$t('skills.my.subtitle')}</Page.Subtitle>
    </Page.HeaderContent>
  </Page.Header>
  <Page.Body>
    {#snippet child()}
      {#if !loaded}
        <Skeleton class="h-64 w-full rounded-md" />
      {:else if !skillsApi.myProfile}
        <Empty title={$t('skills.my.unavailable_title')} description={$t('skills.my.unavailable_description')} icon={TargetIcon} />
      {:else}
        <SkillProfileView profile={skillsApi.myProfile} onChanged={reload} />
      {/if}
    {/snippet}
  </Page.Body>
</Page.Root>
