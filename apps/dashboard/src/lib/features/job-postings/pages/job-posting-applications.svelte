<script lang="ts">
  import * as Page from '@cio/ui/base/page';
  import * as Select from '@cio/ui/base/select';
  import * as Table from '@cio/ui/base/table';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import { Empty } from '@cio/ui/custom/empty';
  import { JOB_APPLICATION_REVIEW_STATUSES } from '@cio/utils/validation/job-postings';
  import BriefcaseBusinessIcon from '@lucide/svelte/icons/briefcase-business';
  import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
  import InboxIcon from '@lucide/svelte/icons/inbox';

  import { currentOrg } from '$lib/utils/store/org';
  import { calDateDiff } from '$lib/utils/functions/date';
  import { t } from '$lib/utils/functions/translations';
  import SkillLevelBadge from '$features/skills/components/skill-level-badge.svelte';
  import { jobPostingsApi } from '../api/job-postings.svelte';
  import ReadinessBadge from '../components/readiness-badge.svelte';
  import StatusPill from '../components/status-pill.svelte';
  import { APPLICATION_TONE_CLASS, PHASE_TONE_CLASS, formatClosingDate } from '../utils/job-posting-utils';
  import type { JobApplicationRow, JobPostingApplications } from '../utils/types';

  interface Props {
    postingId: string;
  }

  let { postingId }: Props = $props();

  let result = $state<JobPostingApplications | null>(null);
  let loaded = $state(false);
  let updatingId = $state<string | null>(null);
  let loadedKey = '';

  $effect(() => {
    const organizationId = $currentOrg.id;
    const key = `${organizationId}:${postingId}`;
    if (!organizationId || key === loadedKey) return;

    loadedKey = key;
    void load();
  });

  async function load() {
    result = await jobPostingsApi.listApplications(postingId);
    loaded = true;
  }

  async function review(application: JobApplicationRow, value: string) {
    const status = JOB_APPLICATION_REVIEW_STATUSES.find((candidate) => candidate === value);
    if (!status || status === application.status) return;

    updatingId = application.id;
    const updated = await jobPostingsApi.reviewApplication(postingId, application.id, status);
    updatingId = null;
    if (updated) await load();
  }
</script>

<svelte:head>
  <title>{result?.posting.title ?? $t('job_postings.admin.title')}</title>
</svelte:head>

<Page.Root class="w-full">
  <Page.Body>
    {#snippet child()}
      <div class="space-y-5">
        <Button href="/jobs" variant="ghost" size="sm" class="-ml-2">
          <ChevronLeftIcon class="size-4" />{$t('job_postings.admin.back')}
        </Button>

        {#if !loaded}
          <Skeleton class="h-24 w-full rounded-xl" />
          <Skeleton class="h-64 w-full rounded-xl" />
        {:else if !result}
          <Empty
            title={$t('job_postings.not_found_title')}
            description={$t('job_postings.not_found_description')}
            icon={BriefcaseBusinessIcon}
          />
        {:else}
          {@const posting = result.posting}
          <header class="space-y-2">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="text-xl font-semibold">{posting.title}</h1>
              <StatusPill
                label={$t(`job_postings.phase.${posting.phase}`)}
                toneClass={PHASE_TONE_CLASS[posting.phase]}
              />
            </div>
            <p class="ui:text-muted-foreground text-sm">
              {[
                posting.roleName,
                $t(`job_postings.employment.${posting.employmentType}`),
                $t('job_postings.openings', { count: posting.openings }),
                posting.closesAt
                  ? $t('job_postings.closes_on', { date: formatClosingDate(posting.closesAt) })
                  : $t('job_postings.no_deadline')
              ].join(' · ')}
            </p>
            {#if result.skills.length}
              <div class="flex flex-wrap gap-1.5">
                {#each result.skills as skill (skill.skillId)}
                  <span class="ui:bg-muted rounded-md px-2 py-0.5 text-xs">
                    {skill.name} · {$t('job_postings.target_level', { level: skill.targetLevel })}
                  </span>
                {/each}
              </div>
            {/if}
          </header>

          {#if result.applications.length === 0}
            <Empty
              title={$t('job_postings.applications.empty_title')}
              description={$t('job_postings.applications.empty_description')}
              icon={InboxIcon}
            />
          {:else}
            <div class="ui:bg-card rounded-xl border">
              <Table.Root>
                <Table.Header>
                  <Table.Row>
                    <Table.Head>{$t('job_postings.applications.table.applicant')}</Table.Head>
                    <Table.Head>{$t('job_postings.applications.table.readiness')}</Table.Head>
                    <Table.Head>{$t('job_postings.applications.table.skills')}</Table.Head>
                    <Table.Head>{$t('job_postings.applications.table.applied')}</Table.Head>
                    <Table.Head>{$t('job_postings.applications.table.status')}</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {#each result.applications as application (application.id)}
                    <Table.Row data-testid="job-application-row">
                      <Table.Cell class="max-w-72 align-top">
                        <span class="block truncate font-medium">{application.fullname}</span>
                        <span class="ui:text-muted-foreground block truncate text-xs">
                          {[
                            application.employeeCode,
                            application.jobTitle || application.currentRoleName,
                            application.email
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                        {#if application.note}
                          <p class="ui:text-muted-foreground mt-1 text-xs whitespace-pre-line">{application.note}</p>
                        {/if}
                      </Table.Cell>
                      <Table.Cell class="align-top">
                        <ReadinessBadge
                          readiness={application.readiness}
                          metCount={application.metCount}
                          requiredCount={application.requiredCount}
                        />
                      </Table.Cell>
                      <Table.Cell class="align-top">
                        <div class="flex max-w-80 flex-wrap gap-1">
                          {#each result.skills as skill (skill.skillId)}
                            <span class="inline-flex items-center gap-1 text-xs" title={skill.name}>
                              <span class="max-w-28 truncate">{skill.name}</span>
                              <SkillLevelBadge
                                level={application.skills.find((entry) => entry.skillId === skill.skillId)?.level ??
                                  null}
                                targetLevel={skill.targetLevel}
                                compact
                              />
                            </span>
                          {/each}
                        </div>
                      </Table.Cell>
                      <Table.Cell class="align-top whitespace-nowrap">{calDateDiff(application.createdAt)}</Table.Cell>
                      <Table.Cell class="align-top">
                        {#if application.status === 'WITHDRAWN'}
                          <StatusPill
                            label={$t('job_postings.application_status.WITHDRAWN')}
                            toneClass={APPLICATION_TONE_CLASS.WITHDRAWN}
                          />
                        {:else}
                          <Select.Root
                            type="single"
                            value={application.status}
                            onValueChange={(value) => review(application, value)}
                            disabled={updatingId === application.id}
                          >
                            <Select.Trigger class="w-40" aria-label={$t('job_postings.applications.table.status')}>
                              <StatusPill
                                label={$t(`job_postings.application_status.${application.status}`)}
                                toneClass={APPLICATION_TONE_CLASS[application.status]}
                              />
                            </Select.Trigger>
                            <Select.Content>
                              {#each JOB_APPLICATION_REVIEW_STATUSES as status (status)}
                                <Select.Item value={status}
                                  >{$t(`job_postings.application_status.${status}`)}</Select.Item
                                >
                              {/each}
                            </Select.Content>
                          </Select.Root>
                        {/if}
                      </Table.Cell>
                    </Table.Row>
                  {/each}
                </Table.Body>
              </Table.Root>
            </div>
          {/if}
        {/if}
      </div>
    {/snippet}
  </Page.Body>
</Page.Root>
