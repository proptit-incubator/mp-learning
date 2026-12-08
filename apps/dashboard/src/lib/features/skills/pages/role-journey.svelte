<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import * as Page from '@cio/ui/base/page';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import * as UnderlineTabs from '@cio/ui/custom/underline-tabs';
  import BriefcaseIcon from '@lucide/svelte/icons/briefcase';
  import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
  import TargetIcon from '@lucide/svelte/icons/target';

  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { skillsApi } from '../api/skills.svelte';
  import RoleJourneyHero from '../components/role-journey-hero.svelte';
  import RoleJourneyTrack from '../components/role-journey-track.svelte';
  import RoleNextAction from '../components/role-next-action.svelte';
  import RolePracticeList from '../components/role-practice-list.svelte';
  import RoleSkillDetail from '../components/role-skill-detail.svelte';
  import TargetRoleDialog from '../components/target-role-dialog.svelte';
  import { provenSkillCount, sortByWorkNeeded, targetLadder } from '../utils/role-journey-utils';
  import type { RoleJourney } from '../utils/types';

  interface Props {
    jobRoleId: string;
  }

  let { jobRoleId }: Props = $props();

  const TABS = ['path', 'practice'] as const;
  type Tab = (typeof TABS)[number];

  function tabFromUrl(): Tab {
    const requested = page.url.searchParams.get('tab');

    return TABS.find((candidate) => candidate === requested) ?? 'path';
  }

  let journey = $state<RoleJourney | null>(null);
  let loaded = $state(false);
  let selectedSkillId = $state<string | null>(null);
  let tab = $state<Tab>(tabFromUrl());
  let targetOpen = $state(false);
  let targetRoleId = $state<string | null>(null);
  let loadedKey = '';

  $effect(() => {
    const organizationId = $currentOrg.id;
    const key = `${organizationId}:${jobRoleId}`;
    if (!organizationId || key === loadedKey) return;

    loadedKey = key;
    void load();
  });

  async function refresh() {
    const [nextJourney] = await Promise.all([skillsApi.getRoleJourney(jobRoleId), skillsApi.loadMyProfile()]);
    journey = nextJourney;
  }

  async function load() {
    await refresh();
    selectedSkillId = journey ? (sortByWorkNeeded(journey.skills)[0]?.skill.id ?? null) : null;
    loaded = true;
  }

  function pickTarget() {
    targetRoleId = jobRoleId;
    targetOpen = true;
  }

  function selectTab(next: string) {
    tab = TABS.find((candidate) => candidate === next) ?? 'path';

    const url = new URL(page.url);
    url.searchParams.set('tab', tab);
    void goto(url, { replaceState: true, noScroll: true, keepFocus: true });
  }

  const profile = $derived(skillsApi.myProfile);
  const selected = $derived(journey?.skills.find((entry) => entry.skill.id === selectedSkillId) ?? null);
  const selectedScenarios = $derived(
    journey && selected
      ? targetLadder(
          selected,
          journey.scenarios.filter((scenario) => scenario.skillIds.includes(selected.skill.id))
        )
      : []
  );
  const selectedCourses = $derived(
    journey && selected ? journey.courses.filter((course) => course.skillId === selected.skill.id) : []
  );
</script>

<svelte:head>
  <title>{journey?.role.name ?? $t('skills.journey.list.title')} · MP Learning</title>
</svelte:head>

<Page.Root class="w-full">
  <Page.Body>
    {#snippet child()}
      <div class="space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <Button href="/lms/skills?tab=roles" variant="ghost" size="sm" class="-ml-2">
            <ChevronLeftIcon class="size-4" />{$t('skills.journey.back')}
          </Button>
          {#if journey && profile && !journey.isCurrent}
            <Button size="sm" onclick={pickTarget} testId="role-journey-set-target">
              <TargetIcon class="size-4" />{$t('skills.target.set_as_target')}
            </Button>
          {/if}
        </div>

        {#if !loaded}
          <Skeleton class="h-48 w-full rounded-2xl" />
          <Skeleton class="h-64 w-full rounded-2xl" />
        {:else if !journey}
          <Empty
            title={$t('skills.journey.unavailable_title')}
            description={$t('skills.journey.unavailable_description')}
            icon={BriefcaseIcon}
          />
        {:else if journey.skills.length === 0}
          <Empty
            title={$t('skills.journey.no_skills_title')}
            description={$t('skills.journey.no_skills_description')}
            icon={BriefcaseIcon}
          />
        {:else}
          <RoleJourneyHero {journey} />

          <UnderlineTabs.Root value={tab} onValueChange={selectTab}>
            <UnderlineTabs.List>
              <UnderlineTabs.Trigger value="path">
                {$t('skills.journey.tabs.path')}
                <Badge variant="outline">{provenSkillCount(journey.skills)}/{journey.skills.length}</Badge>
              </UnderlineTabs.Trigger>
              <UnderlineTabs.Trigger value="practice">
                {$t('skills.journey.tabs.practice')}
                <Badge variant="outline">{journey.scenarios.length}</Badge>
              </UnderlineTabs.Trigger>
            </UnderlineTabs.List>

            <UnderlineTabs.Content value="path" class="space-y-5 pt-5">
              <RoleNextAction {journey} />

              <section class="ui:bg-card rounded-2xl border">
                <header class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 pt-5 sm:px-6">
                  <h2 class="text-base font-semibold">{$t('skills.journey.track.title')}</h2>
                  <p class="ui:text-muted-foreground text-sm">{$t('skills.journey.track.hint')}</p>
                </header>
                <RoleJourneyTrack {journey} {selectedSkillId} onselect={(skillId) => (selectedSkillId = skillId)} />
                {#if selected}
                  {#key selected.skill.id}
                    <RoleSkillDetail entry={selected} scenarios={selectedScenarios} courses={selectedCourses} />
                  {/key}
                {/if}
              </section>
            </UnderlineTabs.Content>

            <UnderlineTabs.Content value="practice" class="pt-5">
              <RolePracticeList {journey} />
            </UnderlineTabs.Content>
          </UnderlineTabs.Root>
        {/if}
      </div>
    {/snippet}
  </Page.Body>
</Page.Root>

{#if profile}
  <TargetRoleDialog bind:open={targetOpen} bind:selectedId={targetRoleId} {profile} onSaved={refresh} />
{/if}
