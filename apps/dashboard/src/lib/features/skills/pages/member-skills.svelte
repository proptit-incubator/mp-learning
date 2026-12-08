<script lang="ts">
  import * as Page from '@cio/ui/base/page';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
  import TargetIcon from '@lucide/svelte/icons/target';

  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { skillsApi } from '../api/skills.svelte';
  import type { SkillProfile } from '../utils/types';
  import SkillProfileView from '../components/skill-profile-view.svelte';

  interface Props {
    profileId: string;
  }

  let { profileId }: Props = $props();

  let profile = $state<SkillProfile | null>(null);
  let loaded = $state(false);

  $effect(() => {
    if (!$currentOrg.id || !profileId) return;

    void reload();
  });

  async function reload() {
    profile = await skillsApi.getProfile(profileId);
    loaded = true;
  }
</script>

<svelte:head>
  <title>{profile?.employee.fullname ?? $t('skills.member.title')} · MP Learning</title>
</svelte:head>

<Page.Root class="w-full">
  <Page.Header>
    <Page.HeaderContent>
      <Button variant="ghost" size="sm" class="-ml-2 w-fit" href="/lms/skills/team">
        <ArrowLeftIcon size={14} />{$t('skills.member.back')}
      </Button>
      <Page.Title>{profile?.employee.fullname ?? $t('skills.member.title')}</Page.Title>
      {#if profile}
        <Page.Subtitle>
          {profile.employee.employeeCode}{profile.employee.jobTitle ? ` · ${profile.employee.jobTitle}` : ''}
        </Page.Subtitle>
      {/if}
    </Page.HeaderContent>
  </Page.Header>
  <Page.Body>
    {#snippet child()}
      {#if !loaded}
        <Skeleton class="h-64 w-full rounded-md" />
      {:else if !profile}
        <Empty title={$t('skills.member.unavailable_title')} description={$t('skills.member.unavailable_description')} icon={TargetIcon} />
      {:else}
        <SkillProfileView {profile} onChanged={reload} />
      {/if}
    {/snippet}
  </Page.Body>
</Page.Root>
