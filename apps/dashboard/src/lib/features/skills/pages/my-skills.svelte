<script lang="ts">
  import { untrack } from 'svelte';
  import * as Page from '@cio/ui/base/page';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Button } from '@cio/ui/base/button';
  import { Empty } from '@cio/ui/custom/empty';
  import TargetIcon from '@lucide/svelte/icons/target';
  import HistoryIcon from '@lucide/svelte/icons/history';
  import SparklesIcon from '@lucide/svelte/icons/sparkles';

  import { currentOrg } from '$lib/utils/store/org';
  import { profile as signedInProfile } from '$lib/utils/store/user';
  import { t } from '$lib/utils/functions/translations';
  import { skillsApi } from '../api/skills.svelte';
  import { snackbar } from '$features/ui/snackbar/store';
  import type { PersonalSkillPlan, SkillProfile } from '../utils/types';
  import PersonalSkillPlanCard from '../components/personal-skill-plan.svelte';
  import SkillProfileView from '../components/skill-profile-view.svelte';

  let loaded = $state(false);
  let loadedOrgId = $state('');
  let loadedActorId = $state('');
  let organizationVersion = 0;
  let profileRequestId = 0;
  let profile = $state<SkillProfile | null>(null);
  let plan = $state<PersonalSkillPlan | null>(null);
  let planLoading = $state(false);
  let planError = $state('skills.plan.load_failed');
  let pendingSkillId = $state<string | null>(null);
  let savingTargetDate = $state(false);
  const nextSkill = $derived(profile?.recommendations[0]);
  const nextEntry = $derived(profile?.skills.find((entry) => entry.skill.id === nextSkill?.skillId));

  $effect(() => {
    const organizationId = $currentOrg.id;
    const actorId = $signedInProfile.id;
    untrack(() => {
      if (organizationId === loadedOrgId && actorId === loadedActorId) return;

      loadedOrgId = organizationId;
      loadedActorId = actorId;
      organizationVersion++;
      loaded = false;
      profile = null;
      plan = null;
      planLoading = false;
      pendingSkillId = null;
      savingTargetDate = false;
      if (!organizationId || !actorId) return;

      void reloadProfile();
      void reloadPlan();
    });
  });

  function isCurrent(version: number) {
    return version === organizationVersion && loadedOrgId === $currentOrg.id && loadedActorId === $signedInProfile.id;
  }

  async function reloadProfile() {
    const version = organizationVersion;
    const requestId = ++profileRequestId;
    const result = await skillsApi.loadMyProfile();
    if (!isCurrent(version) || requestId !== profileRequestId) return;

    profile = result;
    loaded = true;
  }

  async function reloadPlan() {
    if (!loadedOrgId || !loadedActorId || !isCurrent(organizationVersion) || planLoading) return;

    const version = organizationVersion;
    planLoading = true;
    const result = await skillsApi.loadPersonalPlan();
    if (!isCurrent(version)) return;

    plan = result.plan;
    planError = result.errorKey;
    planLoading = false;
  }

  async function setPlanItem(skillId: string, saved: boolean) {
    if (!loadedOrgId || !loadedActorId || !isCurrent(organizationVersion) || !plan || planLoading || pendingSkillId)
      return;

    const version = organizationVersion;
    pendingSkillId = skillId;
    const result = await skillsApi.setPersonalPlanItem(skillId, saved);
    if (!isCurrent(version)) return;

    if (result.plan) {
      plan = result.plan;
      snackbar.success(saved ? 'skills.plan.added' : 'skills.plan.removed');
    } else {
      snackbar.error(result.errorKey);
      await reloadPlan();
    }
    if (isCurrent(version)) pendingSkillId = null;
  }

  async function setTargetDate(skillId: string, targetDate: string | null) {
    if (!loadedOrgId || !loadedActorId || !isCurrent(organizationVersion) || !plan || planLoading || pendingSkillId) {
      return 'skills.plan.date_save_failed';
    }

    const version = organizationVersion;
    pendingSkillId = skillId;
    savingTargetDate = true;
    const result = await skillsApi.setPersonalPlanTargetDate(skillId, targetDate);
    if (!isCurrent(version)) return 'skills.plan.date_save_failed';

    pendingSkillId = null;
    savingTargetDate = false;
    if (!result.plan) return result.errorKey;

    plan = result.plan;
    return null;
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
    {#if loaded && profile && loadedOrgId === $currentOrg.id && loadedActorId === $signedInProfile.id}
      {#if profile.learningPilot}
        <Button href="/lms/coach" class="min-h-11">{$t('learning_coach.title')}</Button>
      {/if}
      <Button href="/lms/skills/history" variant="outline" class="min-h-11" testId="my-skills-assessment-history">
        <HistoryIcon aria-hidden="true" />{$t('skills.assessment_history.title')}
      </Button>
    {/if}
  </Page.Header>
  <Page.Body>
    {#snippet child()}
      {#if !loaded || loadedOrgId !== $currentOrg.id || loadedActorId !== $signedInProfile.id}
        <Skeleton class="h-64 w-full rounded-md" />
      {:else if !profile}
        <Empty
          title={$t('skills.my.unavailable_title')}
          description={$t('skills.my.unavailable_description')}
          icon={TargetIcon}
        />
      {:else}
        {#key `${$currentOrg.id}:${$signedInProfile.id}`}
          <div class="space-y-6">
            {#if profile.learningPilot && nextSkill && nextEntry}
              <section class="ui:bg-primary/5 ui:border-primary/20 flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-start">
                <span class="ui:bg-primary/10 ui:text-primary grid size-11 shrink-0 place-items-center rounded-xl">
                  <SparklesIcon class="size-5" aria-hidden="true" />
                </span>
                <div class="min-w-0 flex-1">
                  <p class="ui:text-muted-foreground text-xs font-medium">{$t('learning_coach.priority')}</p>
                  <h2 class="mt-1 text-lg font-semibold">{nextEntry.skill.name}</h2>
                  {#if nextEntry.skill.description}
                    <p class="ui:text-muted-foreground mt-1 text-sm leading-relaxed">{nextEntry.skill.description}</p>
                  {/if}
                  <div class="mt-4 flex flex-wrap gap-2">
                    {#if nextSkill.scenarios[0]}
                      <Button href={`/lms/practice/${nextSkill.scenarios[0].id}`} size="sm">
                        {$t('learning_coach.find_practice')}
                      </Button>
                    {:else if nextSkill.courses[0]}
                      <Button href={`/lms/explore/${nextSkill.courses[0].id}`} size="sm">{$t('learning_coach.open_course')}</Button>
                    {/if}
                    <Button href={`/lms/coach?skill=${nextSkill.skillId}`} variant="outline" size="sm">
                      {$t('learning_coach.open_for_skill')}
                    </Button>
                  </div>
                </div>
              </section>
            {/if}
            <PersonalSkillPlanCard
              {profile}
              {plan}
              loading={planLoading}
              errorKey={planError}
              {pendingSkillId}
              {savingTargetDate}
              onRetry={reloadPlan}
              onRemove={(skillId) => setPlanItem(skillId, false)}
              onSetTargetDate={setTargetDate}
            />
            <SkillProfileView
              {profile}
              onChanged={reloadProfile}
              personalPlan={plan}
              planBusy={planLoading || pendingSkillId !== null}
              onAddToPlan={(skillId) => setPlanItem(skillId, true)}
            />
          </div>
        {/key}
      {/if}
    {/snippet}
  </Page.Body>
</Page.Root>
