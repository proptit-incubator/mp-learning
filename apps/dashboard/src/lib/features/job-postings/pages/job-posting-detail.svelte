<script lang="ts">
  import { resolve } from '$app/paths';
  import * as Page from '@cio/ui/base/page';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import { TextareaField } from '@cio/ui/custom/textarea-field';
  import { JOB_APPLICATION_NOTE_MAX } from '@cio/utils/validation/job-postings';
  import BriefcaseBusinessIcon from '@lucide/svelte/icons/briefcase-business';
  import CheckIcon from '@lucide/svelte/icons/check';
  import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
  import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';

  import { currentOrg } from '$lib/utils/store/org';
  import { calDateDiff } from '$lib/utils/functions/date';
  import { t } from '$lib/utils/functions/translations';
  import JobRoleImage from '$features/skills/components/job-role-image.svelte';
  import SkillIcon from '$features/skills/components/skill-icon.svelte';
  import SkillLevelBadge from '$features/skills/components/skill-level-badge.svelte';
  import { formatSalaryRange } from '$features/skills/utils/job-role-utils';
  import { jobPostingsApi } from '../api/job-postings.svelte';
  import ReadinessBadge from '../components/readiness-badge.svelte';
  import StatusPill from '../components/status-pill.svelte';
  import {
    APPLICATION_TONE_CLASS,
    PHASE_TONE_CLASS,
    formatClosingDate,
    renderPostingDescription
  } from '../utils/job-posting-utils';
  import type { JobPostingDetail } from '../utils/types';

  interface Props {
    postingId: string;
  }

  let { postingId }: Props = $props();

  let posting = $state<JobPostingDetail | null>(null);
  let loaded = $state(false);
  let note = $state('');
  let loadedKey = '';

  $effect(() => {
    const organizationId = $currentOrg.id;
    const key = `${organizationId}:${postingId}`;
    if (!organizationId || key === loadedKey) return;

    loadedKey = key;
    void load();
  });

  async function load() {
    posting = await jobPostingsApi.getPosting(postingId);
    loaded = true;
  }

  async function apply() {
    const applied = await jobPostingsApi.apply(postingId, note);
    if (!applied) return;

    note = '';
    await load();
  }

  async function withdraw() {
    const withdrawn = await jobPostingsApi.withdraw(postingId);
    if (withdrawn) await load();
  }

  const descriptionHtml = $derived(posting ? renderPostingDescription(posting.description) : '');
  const salary = $derived(posting ? formatSalaryRange(posting.salaryMin, posting.salaryMax) : null);
  const gapSkills = $derived(posting?.skills.filter((entry) => !entry.met) ?? []);
  const liveApplication = $derived(
    posting?.application && posting.application.status !== 'WITHDRAWN' ? posting.application : null
  );
</script>

<svelte:head>
  <title>{posting?.title ?? $t('lms_navigation.jobs')} · MP Learning</title>
</svelte:head>

<Page.Root class="w-full">
  <Page.Body>
    {#snippet child()}
      <div class="space-y-5">
        <Button href="/lms/jobs" variant="ghost" size="sm" class="-ml-2">
          <ChevronLeftIcon class="size-4" />{$t('job_postings.detail.back')}
        </Button>

        {#if !loaded}
          <Skeleton class="h-40 w-full rounded-2xl" />
          <Skeleton class="h-64 w-full rounded-2xl" />
        {:else if !posting}
          <Empty
            title={$t('job_postings.not_found_title')}
            description={$t('job_postings.not_found_description')}
            icon={BriefcaseBusinessIcon}
          />
        {:else}
          <header class="ui:bg-card flex flex-wrap items-start gap-4 rounded-2xl border p-5">
            <JobRoleImage imageUrl={posting.roleImageUrl} size={64} />
            <div class="min-w-0 flex-1 space-y-2">
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="text-xl font-semibold">{posting.title}</h1>
                {#if posting.phase !== 'OPEN'}
                  <StatusPill
                    label={$t(`job_postings.phase.${posting.phase}`)}
                    toneClass={PHASE_TONE_CLASS[posting.phase]}
                  />
                {/if}
              </div>
              <p class="ui:text-muted-foreground text-sm">
                {[
                  posting.roleName,
                  posting.department,
                  posting.location,
                  $t(`job_postings.employment.${posting.employmentType}`),
                  $t('job_postings.openings', { count: posting.openings })
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <div class="flex flex-wrap items-center gap-3 text-sm">
                {#if salary}
                  <span class="font-medium text-emerald-700 dark:text-emerald-300">{salary}</span>
                {/if}
                <span class="ui:text-muted-foreground">
                  {posting.closesAt
                    ? $t('job_postings.closes_on', { date: formatClosingDate(posting.closesAt) })
                    : $t('job_postings.no_deadline')}
                </span>
                <ReadinessBadge
                  readiness={posting.readiness}
                  metCount={posting.metCount}
                  requiredCount={posting.requiredCount}
                />
              </div>
            </div>
          </header>

          <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div class="min-w-0 space-y-5">
              <section class="ui:bg-card rounded-2xl border p-5">
                <h2 class="mb-3 text-base font-semibold">{$t('job_postings.detail.about')}</h2>
                {#if descriptionHtml}
                  <div class="prose prose-sm dark:prose-invert max-w-none">
                    <!-- eslint-disable-next-line svelte/no-at-html-tags -->
                    {@html descriptionHtml}
                  </div>
                {:else if posting.roleDescription}
                  <p class="text-sm whitespace-pre-line">{posting.roleDescription}</p>
                {:else}
                  <p class="ui:text-muted-foreground text-sm">{$t('job_postings.detail.no_description')}</p>
                {/if}
              </section>

              <section class="ui:bg-card rounded-2xl border">
                <header class="px-5 pt-5">
                  <h2 class="text-base font-semibold">{$t('job_postings.detail.skills_title')}</h2>
                  <p class="ui:text-muted-foreground mt-1 text-sm">{$t('job_postings.detail.skills_hint')}</p>
                </header>
                {#if posting.skills.length === 0}
                  <p class="ui:text-muted-foreground px-5 py-4 text-sm">{$t('job_postings.detail.no_skills')}</p>
                {:else}
                  <ul class="divide-y px-2 py-2">
                    {#each posting.skills as entry (entry.skill.id)}
                      <li>
                        <a
                          href={resolve(`/lms/skills/library/${entry.skill.id}`, {})}
                          class="ui:hover:bg-muted/60 group flex items-center gap-3 rounded-lg px-3 py-2.5"
                        >
                          <SkillIcon icon={entry.skill.icon} badge />
                          <span class="min-w-0 flex-1">
                            <span class="block truncate text-sm font-medium">{entry.skill.name}</span>
                            {#if entry.isCore}
                              <span class="ui:text-muted-foreground text-xs">{$t('job_postings.detail.core')}</span>
                            {/if}
                          </span>
                          {#if entry.met}
                            <CheckIcon class="size-4 text-emerald-600" aria-label={$t('job_postings.detail.met')} />
                          {/if}
                          <SkillLevelBadge level={entry.level} targetLevel={entry.targetLevel} />
                          <span class="ui:text-muted-foreground text-xs whitespace-nowrap">
                            {$t('job_postings.target_level', { level: entry.targetLevel })}
                          </span>
                          <ChevronRightIcon class="ui:text-muted-foreground size-4 shrink-0" />
                        </a>
                      </li>
                    {/each}
                  </ul>
                {/if}
              </section>
            </div>

            <aside class="space-y-5">
              <section class="ui:bg-card space-y-3 rounded-2xl border p-5" data-testid="job-apply-panel">
                <h2 class="text-base font-semibold">{$t('job_postings.detail.apply_title')}</h2>
                {#if liveApplication}
                  <div class="flex flex-wrap items-center gap-2 text-sm">
                    <StatusPill
                      label={$t(`job_postings.application_status.${liveApplication.status}`)}
                      toneClass={APPLICATION_TONE_CLASS[liveApplication.status]}
                    />
                    <span class="ui:text-muted-foreground">
                      {$t('job_postings.detail.applied_ago', { time: calDateDiff(liveApplication.createdAt) })}
                    </span>
                  </div>
                  {#if liveApplication.note}
                    <p class="ui:text-muted-foreground text-sm whitespace-pre-line">{liveApplication.note}</p>
                  {/if}
                  {#if posting.canWithdraw}
                    <Button
                      variant="outline"
                      class="w-full"
                      loading={jobPostingsApi.isSaving}
                      onclick={withdraw}
                      testId="job-withdraw"
                    >
                      {$t('job_postings.detail.withdraw')}
                    </Button>
                  {/if}
                {:else if posting.canApply}
                  <p class="ui:text-muted-foreground text-sm">{$t('job_postings.detail.apply_hint')}</p>
                  <TextareaField
                    label={$t('job_postings.detail.note')}
                    placeholder={$t('job_postings.detail.note_placeholder')}
                    bind:value={note}
                    maxlength={JOB_APPLICATION_NOTE_MAX}
                    rows={4}
                    testId="job-apply-note"
                  />
                  <Button class="w-full" loading={jobPostingsApi.isSaving} onclick={apply} testId="job-apply">
                    {$t('job_postings.detail.apply')}
                  </Button>
                {:else}
                  <p class="ui:text-muted-foreground text-sm">{$t('job_postings.detail.not_accepting')}</p>
                {/if}
              </section>

              {#if gapSkills.length}
                <section class="ui:bg-card space-y-3 rounded-2xl border p-5">
                  <h2 class="text-base font-semibold">{$t('job_postings.detail.gaps_title')}</h2>
                  <p class="ui:text-muted-foreground text-sm">{$t('job_postings.detail.gaps_hint')}</p>
                  <ul class="space-y-1.5">
                    {#each gapSkills as entry (entry.skill.id)}
                      <li>
                        <a
                          href={resolve(`/lms/skills/library/${entry.skill.id}`, {})}
                          class="ui:text-primary inline-flex items-center gap-1.5 text-sm font-medium hover:underline"
                        >
                          <SkillIcon icon={entry.skill.icon} size={14} />
                          {entry.skill.name}
                          <span class="ui:text-muted-foreground text-xs font-normal">
                            {$t('job_postings.detail.gap_levels', {
                              level: entry.level ?? 0,
                              target: entry.targetLevel
                            })}
                          </span>
                        </a>
                      </li>
                    {/each}
                  </ul>
                </section>
              {/if}
            </aside>
          </div>
        {/if}
      </div>
    {/snippet}
  </Page.Body>
</Page.Root>
