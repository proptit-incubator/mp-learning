<script lang="ts">
  import * as Page from '@cio/ui/base/page';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import RouteIcon from '@lucide/svelte/icons/route';

  import { employeesApi } from '$features/employees/api/employees.svelte';
  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { onboardingPathsApi } from '../api/onboarding-paths.svelte';
  import MyPathCard from '../components/my-path-card.svelte';
  import TeamProgressSection from '../components/team-progress-section.svelte';

  let loadedOrgId = '';
  let teamLoaded = false;

  const isManager = $derived(Boolean(employeesApi.access?.isManager));

  $effect(() => {
    const organizationId = $currentOrg.id;
    if (!organizationId || organizationId === loadedOrgId) return;

    loadedOrgId = organizationId;
    void employeesApi.loadAccess(organizationId);
    void onboardingPathsApi.listMine();
  });

  $effect(() => {
    if (!isManager || teamLoaded) return;

    teamLoaded = true;
    void onboardingPathsApi.listPaths();
  });
</script>

<svelte:head>
  <title>{$t('onboarding_paths.learner.title')}</title>
</svelte:head>

<Page.Root class="w-full">
  <Page.Header>
    <Page.HeaderContent>
      <Page.Eyebrow>{$t('lms_navigation.group_learning')}</Page.Eyebrow>
      <Page.Title>{$t('onboarding_paths.learner.title')}</Page.Title>
      <Page.Subtitle>{$t('onboarding_paths.learner.subtitle')}</Page.Subtitle>
    </Page.HeaderContent>
  </Page.Header>

  <Page.Body>
    {#snippet child()}
      {#if onboardingPathsApi.myPaths === null}
        <div class="grid gap-4 lg:grid-cols-2">
          <Skeleton class="h-36 w-full rounded-2xl" />
          <Skeleton class="h-36 w-full rounded-2xl" />
        </div>
      {:else if onboardingPathsApi.myPaths.length === 0}
        <Empty
          title={$t('onboarding_paths.learner.empty_title')}
          description={$t('onboarding_paths.learner.empty_description')}
          icon={RouteIcon}
          variant="page"
        />
      {:else}
        <div class="grid gap-4 lg:grid-cols-2">
          {#each onboardingPathsApi.myPaths as path (path.id)}
            <MyPathCard {path} />
          {/each}
        </div>
      {/if}

      {#if isManager}
        <TeamProgressSection />
      {/if}
    {/snippet}
  </Page.Body>
</Page.Root>
