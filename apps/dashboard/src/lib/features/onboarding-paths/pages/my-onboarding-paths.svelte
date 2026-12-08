<script lang="ts">
  import { goto } from '$app/navigation';
  import * as Page from '@cio/ui/base/page';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import RouteIcon from '@lucide/svelte/icons/route';

  import { employeesApi } from '$features/employees/api/employees.svelte';
  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { onboardingPathsApi } from '../api/onboarding-paths.svelte';
  import ExplorePathCard from '../components/explore-path-card.svelte';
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
    void onboardingPathsApi.listExplore();
  });

  $effect(() => {
    if (!isManager || teamLoaded) return;

    teamLoaded = true;
    void onboardingPathsApi.listPaths();
  });

  async function handleJoin(pathId: string) {
    const joined = await onboardingPathsApi.joinPath(pathId);
    if (!joined) return;

    await goto(`/lms/onboarding-paths/${joined.id}`);
  }
</script>

<svelte:head>
  <title>{$t('onboarding_paths.learner.title')} · MP Learning</title>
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

      {#if onboardingPathsApi.explorePaths?.length}
        <section class="space-y-3" data-testid="explore-onboarding-paths">
          <div>
            <h2 class="text-lg font-semibold">{$t('onboarding_paths.explore.title')}</h2>
            <p class="ui:text-muted-foreground text-sm">{$t('onboarding_paths.explore.subtitle')}</p>
          </div>
          <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {#each onboardingPathsApi.explorePaths as path (path.id)}
              <ExplorePathCard
                {path}
                isJoining={onboardingPathsApi.joiningPathId === path.id}
                disabled={Boolean(onboardingPathsApi.joiningPathId)}
                onjoin={handleJoin}
              />
            {/each}
          </div>
        </section>
      {/if}

      {#if isManager}
        <TeamProgressSection />
      {/if}
    {/snippet}
  </Page.Body>
</Page.Root>
