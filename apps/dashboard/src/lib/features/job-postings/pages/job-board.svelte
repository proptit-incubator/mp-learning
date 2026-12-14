<script lang="ts">
  import { resolve } from '$app/paths';
  import * as Page from '@cio/ui/base/page';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import BriefcaseBusinessIcon from '@lucide/svelte/icons/briefcase-business';
  import CalendarClockIcon from '@lucide/svelte/icons/calendar-clock';
  import MapPinIcon from '@lucide/svelte/icons/map-pin';

  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import JobRoleImage from '$features/skills/components/job-role-image.svelte';
  import { formatSalaryRange } from '$features/skills/utils/job-role-utils';
  import { jobPostingsApi } from '../api/job-postings.svelte';
  import ReadinessBadge from '../components/readiness-badge.svelte';
  import StatusPill from '../components/status-pill.svelte';
  import { APPLICATION_TONE_CLASS, formatClosingDate } from '../utils/job-posting-utils';

  let loadedOrgId = '';

  const postings = $derived(jobPostingsApi.openPostings);

  $effect(() => {
    const organizationId = $currentOrg.id;
    if (!organizationId || organizationId === loadedOrgId) return;

    loadedOrgId = organizationId;
    void jobPostingsApi.listOpen();
  });
</script>

<svelte:head>
  <title>{$t('lms_navigation.jobs')} · MP Learning</title>
</svelte:head>

<Page.Root class="w-full">
  <Page.Header>
    <Page.HeaderContent>
      <Page.Title>{$t('lms_navigation.jobs')}</Page.Title>
      <Page.Subtitle>{$t('job_postings.board.subtitle')}</Page.Subtitle>
    </Page.HeaderContent>
  </Page.Header>
  <Page.Body>
    {#snippet child()}
      {#if postings === null}
        <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {#each [0, 1, 2] as placeholder (placeholder)}
            <Skeleton class="h-44 w-full rounded-2xl" />
          {/each}
        </div>
      {:else if postings.length === 0}
        <Empty
          title={$t('job_postings.board.empty_title')}
          description={$t('job_postings.board.empty_description')}
          icon={BriefcaseBusinessIcon}
          variant="page"
        />
      {:else}
        <ul class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {#each postings as posting (posting.id)}
            {@const salary = formatSalaryRange(posting.salaryMin, posting.salaryMax)}
            <li>
              <a
                href={resolve(`/lms/jobs/${posting.id}`, {})}
                class="ui:bg-card ui:hover:border-primary/40 flex h-full flex-col gap-3 rounded-2xl border p-4 transition-colors"
                data-testid="job-posting-card"
              >
                <div class="flex items-start gap-3">
                  <JobRoleImage imageUrl={posting.roleImageUrl} size={44} />
                  <div class="min-w-0 flex-1">
                    <h2 class="line-clamp-2 font-semibold">{posting.title}</h2>
                    <p class="ui:text-muted-foreground truncate text-xs">
                      {[posting.roleName, posting.department].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                </div>

                <div class="ui:text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  <span>{$t(`job_postings.employment.${posting.employmentType}`)}</span>
                  {#if posting.location}
                    <span class="inline-flex items-center gap-1"><MapPinIcon class="size-3" />{posting.location}</span>
                  {/if}
                  <span class="inline-flex items-center gap-1">
                    <CalendarClockIcon class="size-3" />
                    {posting.closesAt
                      ? $t('job_postings.closes_on', { date: formatClosingDate(posting.closesAt) })
                      : $t('job_postings.no_deadline')}
                  </span>
                </div>

                {#if salary}
                  <p class="text-sm font-medium text-emerald-700 dark:text-emerald-300">{salary}</p>
                {/if}

                <div class="mt-auto flex flex-wrap items-center gap-2">
                  <ReadinessBadge
                    readiness={posting.readiness}
                    metCount={posting.metCount}
                    requiredCount={posting.requiredCount}
                  />
                  {#if posting.application}
                    <StatusPill
                      label={$t(`job_postings.application_status.${posting.application.status}`)}
                      toneClass={APPLICATION_TONE_CLASS[posting.application.status]}
                    />
                  {/if}
                  {#if posting.isCurrentRole}
                    <span class="ui:text-muted-foreground text-xs">{$t('job_postings.current_role')}</span>
                  {/if}
                </div>
              </a>
            </li>
          {/each}
        </ul>
      {/if}
    {/snippet}
  </Page.Body>
</Page.Root>
