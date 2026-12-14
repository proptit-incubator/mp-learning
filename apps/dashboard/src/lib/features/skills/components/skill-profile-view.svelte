<script lang="ts">
  import { tick } from 'svelte';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { Progress } from '@cio/ui/base/progress';
  import { Empty } from '@cio/ui/custom/empty';
  import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
  import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
  import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
  import PhoneCallIcon from '@lucide/svelte/icons/phone-call';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import BriefcaseIcon from '@lucide/svelte/icons/briefcase';
  import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
  import HistoryIcon from '@lucide/svelte/icons/history';
  import ListChecksIcon from '@lucide/svelte/icons/list-checks';
  import LockOpenIcon from '@lucide/svelte/icons/lock-open';
  import TargetIcon from '@lucide/svelte/icons/target';
  import TrendingUpIcon from '@lucide/svelte/icons/trending-up';
  import RouteIcon from '@lucide/svelte/icons/route';
  import { isSkillProven, skillJourneyStatus, type SkillJourneyStatus } from '@cio/utils/functions/skill-journey';
  import { SKILL_RATING_SOURCES } from '@cio/utils/validation/skills';

  import { t } from '$lib/utils/functions/translations';
  import { calDateDiff } from '$lib/utils/functions/date';
  import {
    JOURNEY_STATUS_FILL,
    JOURNEY_STATUS_KEY,
    JOURNEY_STATUS_LEGEND_KEY,
    JOURNEY_STATUS_ORDER,
    JOURNEY_STATUS_PILL,
    JOURNEY_STATUS_SEQUENCE
  } from '../utils/role-journey-utils';
  import { skillLevelKey, skillSourceKey } from '../utils/skill-levels';
  import type { SkillProfile, SkillProfileEntry } from '../utils/types';
  import { practiceApi } from '$features/practice/api/practice.svelte';
  import JobRoleFacts from './job-role-facts.svelte';
  import JobRoleImage from './job-role-image.svelte';
  import RateSkillDialog from './rate-skill-dialog.svelte';
  import SkillIcon from './skill-icon.svelte';
  import SkillLevelLadder from './skill-level-ladder.svelte';
  import SkillLevelMeter from './skill-level-meter.svelte';

  interface Props {
    profile: SkillProfile;
    showRolePaths?: boolean;
    /** Lets the person set their own target job role; the profile then reads as theirs, not as an HR assignment. */
    onPickTarget?: () => void;
    onChanged: () => void;
    /** A skill to open and scroll to, e.g. from a link on an onboarding path. */
    focusSkillId?: string | null;
  }

  let { profile, showRolePaths = true, onPickTarget, onChanged, focusSkillId = null }: Props = $props();

  let expanded = $state<string | null>(null);
  let showAllHistory = $state(false);
  let rating = $state<SkillProfileEntry | null>(null);
  let rateOpen = $state(false);
  let focusedSkillId: string | null = null;

  $effect(() => {
    const skillId = focusSkillId;
    if (!skillId || skillId === focusedSkillId) return;
    if (!profile.skills.some((entry) => entry.skill.id === skillId)) return;

    focusedSkillId = skillId;
    expanded = skillId;
    void tick().then(() =>
      document.getElementById(`skill-${skillId}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    );
  });

  const HISTORY_PREVIEW = 3;
  const ALL_CATEGORIES = 'all';
  const UNCATEGORIZED = 'none';

  let categoryFilter = $state(ALL_CATEGORIES);

  function categoryKey(entry: SkillProfileEntry): string {
    return entry.skill.categoryId ?? UNCATEGORIZED;
  }

  const categoryOptions = $derived.by(() => {
    const options = new Map<string, { key: string; name: string | null; order: number | null }>();
    for (const entry of profile.skills) {
      const key = categoryKey(entry);
      if (!options.has(key)) options.set(key, { key, name: entry.skill.categoryName, order: entry.skill.categoryOrder });
    }

    return [...options.values()].sort(
      (first, second) =>
        (first.order ?? Number.MAX_SAFE_INTEGER) - (second.order ?? Number.MAX_SAFE_INTEGER) ||
        (first.name ?? '').localeCompare(second.name ?? '', 'vi')
    );
  });

  function isShown(entry: SkillProfileEntry): boolean {
    return categoryFilter === ALL_CATEGORIES || categoryKey(entry) === categoryFilter;
  }

  const BLOCK_TITLE = 'flex items-center gap-2 text-sm font-semibold';

  const roleEntries = $derived(
    profile.skills
      .filter((entry) => entry.inRole)
      .sort((first, second) => workRank(first) - workRank(second) || (second.gap ?? 0) - (first.gap ?? 0))
  );
  const pathEntries = $derived(
    profile.skills
      .filter((entry) => !entry.inRole && entry.pathNames.length > 0)
      .sort((first, second) => workRank(first) - workRank(second) || (second.gap ?? 0) - (first.gap ?? 0))
  );
  const otherEntries = $derived(profile.skills.filter((entry) => !entry.inRole && entry.pathNames.length === 0));
  const shownRoleEntries = $derived(roleEntries.filter(isShown));
  const shownPathEntries = $derived(pathEntries.filter(isShown));
  const shownOtherEntries = $derived(otherEntries.filter(isShown));
  const otherGroups = $derived(
    categoryOptions
      .map((option) => ({
        ...option,
        entries: shownOtherEntries.filter((entry) => categoryKey(entry) === option.key)
      }))
      .filter((group) => group.entries.length > 0)
  );
  const statusCounts = $derived.by(() => {
    const tally: Record<SkillJourneyStatus, number> = { PROVEN: 0, EXPIRING: 0, UNVERIFIED: 0, BELOW: 0, NONE: 0 };
    for (const entry of roleEntries) {
      const status = statusOf(entry);
      if (status) tally[status] += 1;
    }

    return tally;
  });
  const shownStatuses = $derived(JOURNEY_STATUS_SEQUENCE.filter((status) => statusCounts[status] > 0));
  const provenCount = $derived(statusCounts.PROVEN + statusCounts.EXPIRING);
  const unprovenCount = $derived(roleEntries.length - provenCount);
  const canRate = $derived(profile.viewer.isSelf || profile.viewer.canRateAsManager);
  const recommendationsBySkill = $derived(new Map(profile.recommendations.map((item) => [item.skillId, item])));

  const pathSkillById = $derived(new Map(profile.pathSkills.map((skill) => [skill.id, skill])));
  const rolesBySkill = $derived.by(() => {
    const names: Record<string, string[]> = {};
    for (const path of profile.rolePaths) {
      for (const skillId of path.skillIds) names[skillId] = [...(names[skillId] ?? []), path.name];
    }

    return names;
  });

  const assignedScenarioIds = $derived(new Set(profile.assignments.map((assignment) => assignment.scenarioId)));

  async function assignScenario(scenarioId: string) {
    const assigned = await practiceApi.assign(scenarioId, [profile.employee.profileId], null, '');
    if (assigned !== null) onChanged();
  }

  async function cancelAssignment(assignmentId: string) {
    if (await practiceApi.cancelAssignment(assignmentId)) onChanged();
  }

  function formatDueDate(dueDate: string): string {
    const [year, month, day] = dueDate.split('-');

    return `${day}/${month}/${year}`;
  }

  function statusOf(entry: SkillProfileEntry): SkillJourneyStatus | null {
    return entry.targetLevel ? skillJourneyStatus(entry, entry.targetLevel) : null;
  }

  function workRank(entry: SkillProfileEntry): number {
    const status = statusOf(entry);

    return status ? JOURNEY_STATUS_ORDER[status] : JOURNEY_STATUS_ORDER.PROVEN + 1;
  }

  function openRating(entry: SkillProfileEntry) {
    rating = entry;
    rateOpen = true;
  }

  function toggle(skillId: string) {
    expanded = expanded === skillId ? null : skillId;
    showAllHistory = false;
  }

  function historyFor(skillId: string) {
    return profile.history.filter((item) => item.skillId === skillId).slice(0, 6);
  }
</script>

<div class="space-y-6">
  <section class="ui:bg-card overflow-hidden rounded-2xl border" data-testid="skill-profile-summary">
    <div class="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 p-5">
      <div class="min-w-0 flex-1 basis-72">
        <p class="ui:text-muted-foreground text-xs font-semibold tracking-wide uppercase">
          {$t(onPickTarget ? 'skills.target.label' : 'skills.profile.role')}
        </p>
        <p class="mt-0.5 text-lg font-semibold">
          {profile.jobRole?.name ?? $t(onPickTarget ? 'skills.target.none_title' : 'skills.profile.no_role')}
        </p>
        {#if profile.jobRole?.description}
          <p class="ui:text-muted-foreground mt-1 max-w-2xl text-sm">{profile.jobRole.description}</p>
        {/if}
        {#if !profile.jobRole}
          <p class="ui:text-muted-foreground mt-1 max-w-2xl text-sm">
            {$t(onPickTarget ? 'skills.target.none_hint' : 'skills.profile.no_role_hint')}
          </p>
        {/if}
      </div>
      {#if onPickTarget}
        <Button
          size="sm"
          variant={profile.jobRole ? 'outline' : 'default'}
          onclick={onPickTarget}
          testId="target-role-pick"
        >
          <TargetIcon class="size-4" />{$t(profile.jobRole ? 'skills.target.change' : 'skills.target.set')}
        </Button>
      {/if}
    </div>

    {#if roleEntries.length}
      {@const progressLabel = $t('skills.journey.list.progress', { proven: provenCount, total: roleEntries.length })}
      <div class="border-t px-5 py-4">
        <p class="text-sm font-semibold">{progressLabel}</p>
        <div class="mt-2.5 flex h-2 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={progressLabel}>
          {#each shownStatuses as status (status)}
            <span class={JOURNEY_STATUS_FILL[status]} style:flex-grow={statusCounts[status]}></span>
          {/each}
        </div>
        <ul class="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs" data-testid="skill-status-legend">
          {#each shownStatuses as status (status)}
            <li class="inline-flex items-center gap-1.5">
              <span class="size-2 rounded-full {JOURNEY_STATUS_FILL[status]}" aria-hidden="true"></span>
              <span class="ui:text-muted-foreground">{$t(JOURNEY_STATUS_LEGEND_KEY[status])}</span>
              <span class="font-semibold tabular-nums">{statusCounts[status]}</span>
            </li>
          {/each}
        </ul>
      </div>
    {/if}

    {#if profile.viewer.isSelf && unprovenCount > 0}
      <a
        href="/lms/practice"
        class="ui:bg-primary/5 ui:hover:bg-primary/10 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t px-5 py-3 text-sm transition-colors"
      >
        <span>{$t('skills.profile.practice_cta', { count: unprovenCount })}</span>
        <span class="ui:text-primary inline-flex shrink-0 items-center gap-1 font-medium">
          {$t('skills.profile.practice_cta_action')}<ArrowRightIcon size={14} />
        </span>
      </a>
    {/if}
  </section>

  {#if showRolePaths && profile.rolePaths.length}
    <section data-testid="skill-role-paths">
      <h2 class="flex items-center gap-2 text-sm font-semibold">
        <LockOpenIcon size={16} class="ui:text-primary" />{$t('skills.profile.paths.title')}
      </h2>
      <p class="ui:text-muted-foreground mt-0.5 text-xs">{$t('skills.profile.paths.hint')}</p>
      <ul class="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {#each profile.rolePaths as path (path.id)}
          {@const met = path.skillIds.length - path.missingSkillIds.length}
          {@const isReady = path.readiness === 'READY'}
          <li
            class="flex flex-col rounded-2xl border p-4 {isReady
              ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30'
              : 'ui:bg-card'}"
          >
            <div class="flex items-start justify-between gap-2">
              <p class="flex min-w-0 items-center gap-2.5 font-semibold">
                <JobRoleImage imageUrl={path.imageUrl} size={36} />
                <span class="truncate">{path.name}</span>
              </p>
              {#if path.isCurrent}
                <Badge variant="secondary" class="shrink-0">{$t('skills.profile.paths.current')}</Badge>
              {/if}
            </div>
            <div class="mt-3 flex flex-wrap items-center gap-1" aria-hidden="true">
              {#each path.skillIds as skillId (skillId)}
                <SkillIcon
                  icon={pathSkillById.get(skillId)?.icon}
                  size={13}
                  badge
                  class={path.missingSkillIds.includes(skillId) ? 'opacity-30 grayscale' : ''}
                />
              {/each}
            </div>
            <div class="mt-3">
              <JobRoleFacts
                salaryMin={path.salaryMin}
                salaryMax={path.salaryMax}
                jdFileKey={path.jdFileKey}
                jdFileName={path.jdFileName}
              />
            </div>
            <Progress value={(met / path.skillIds.length) * 100} class="mt-3 h-1.5" />
            <p class="mt-2 text-xs">
              {#if isReady}
                <span class="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-300">
                  <CircleCheckIcon size={13} />{$t('skills.profile.paths.ready')}
                </span>
              {:else if path.readiness === 'UNVERIFIED'}
                <span class="text-amber-600">{$t('skills.profile.paths.unverified')}</span>
              {:else}
                <span class="font-medium">
                  {$t('skills.profile.paths.progress', { met, total: path.skillIds.length })}
                </span>
                <span class="ui:text-muted-foreground block">
                  {$t('skills.profile.paths.missing', {
                    skills: path.missingSkillIds.map((skillId) => pathSkillById.get(skillId)?.name ?? '').join(', ')
                  })}
                </span>
              {/if}
            </p>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if profile.assignments.length}
    <section class="rounded-lg border p-4" data-testid="skill-profile-assignments">
      <h2 class="text-sm font-semibold">{$t('practice.assign.open_title')}</h2>
      <ul class="mt-2 divide-y">
        {#each profile.assignments as assignment (assignment.id)}
          <li class="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <span class="min-w-0">
              <a href={`/lms/practice/${assignment.scenarioId}`} class="font-medium hover:underline"
                >{assignment.scenarioTitle}</a
              >
              <span class="ui:text-muted-foreground block text-xs">
                {assignment.assignedByName ?? ''}
                {#if assignment.dueDate}· {$t('practice.assign.due', { date: formatDueDate(assignment.dueDate) })}{/if}
              </span>
            </span>
            {#if profile.viewer.canAssignPractice}
              <Button size="xs" variant="ghost" onclick={() => cancelAssignment(assignment.id)}>
                {$t('practice.assign.cancel')}
              </Button>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  {#snippet skillRow(entry: SkillProfileEntry)}
    {@const recommendation = recommendationsBySkill.get(entry.skill.id)}
    {@const isOpen = expanded === entry.skill.id}
    {@const status = statusOf(entry)}
    {@const hasNextSteps = Boolean(recommendation) || (entry.gap ?? 0) > 0}
    {@const neededFor = rolesBySkill[entry.skill.id] ?? []}
    {@const ratedSources = SKILL_RATING_SOURCES.filter((source) => entry.bySource[source])}
    {@const history = historyFor(entry.skill.id)}
    <li id="skill-{entry.skill.id}" class="scroll-mt-20 border-t first:border-t-0">
      <button
        type="button"
        class="ui:hover:bg-muted/40 relative flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-left transition-colors"
        aria-expanded={isOpen}
        onclick={() => toggle(entry.skill.id)}
      >
        <span class="flex min-w-0 flex-1 basis-56 items-center gap-3 pr-7 sm:pr-0">
          <SkillIcon icon={entry.skill.icon} badge />
          <span class="min-w-0">
            <span class="line-clamp-2 leading-snug font-medium">{entry.skill.name}</span>
            <span class="ui:text-muted-foreground block truncate text-xs">
              {entry.skill.categoryName ?? ''}{entry.isCore
                ? `${entry.skill.categoryName ? ' · ' : ''}${$t('skills.profile.core')}`
                : ''}
            </span>
          </span>
        </span>
        <span class="flex flex-wrap items-center gap-x-3 gap-y-1.5 sm:flex-nowrap">
          <SkillLevelMeter level={entry.level} targetLevel={entry.targetLevel} />
          {#if status}
            <span class="flex justify-start sm:w-36">
              <span
                class="rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap {JOURNEY_STATUS_PILL[status]}"
              >
                {$t(JOURNEY_STATUS_KEY[status], { count: entry.gap ?? 0 })}
              </span>
            </span>
          {/if}
          <ChevronDownIcon
            size={16}
            class="ui:text-muted-foreground absolute top-4 right-4 shrink-0 transition-transform sm:static {isOpen
              ? 'rotate-180'
              : ''}"
          />
        </span>
      </button>

      {#if isOpen}
        <div class="ui:bg-muted/30 space-y-6 border-t px-4 py-5 sm:px-5" data-testid="skill-detail">
          {#if entry.skill.description || profile.viewer.isSelf}
            <div class="flex flex-wrap items-start justify-between gap-3">
              {#if entry.skill.description}
                <p class="ui:text-muted-foreground max-w-prose text-sm">{entry.skill.description}</p>
              {/if}
              {#if profile.viewer.isSelf}
                <Button
                  href={`/lms/skills/library/${entry.skill.id}`}
                  size="xs"
                  variant="outline"
                  class="ml-auto"
                  testId="skill-library-link"
                >
                  {$t('skills.profile.open_skill')}<ExternalLinkIcon size={13} />
                </Button>
              {/if}
            </div>
          {/if}

          <section>
            <h3 class={BLOCK_TITLE}>
              <TrendingUpIcon size={15} class="ui:text-muted-foreground" />{$t('skills.profile.ladder_title')}
            </h3>
            <div class="mt-2.5">
              <SkillLevelLadder
                level={entry.level}
                targetLevel={entry.targetLevel}
                descriptors={entry.skill.levelDescriptors}
                isSelf={profile.viewer.isSelf}
                isProven={!status || isSkillProven(status)}
              />
            </div>
          </section>

          <div class="grid gap-x-8 gap-y-6 {hasNextSteps ? 'lg:grid-cols-2' : ''}">
            {#if hasNextSteps}
              <section>
                <h3 class={BLOCK_TITLE}>
                  <ListChecksIcon size={15} class="ui:text-muted-foreground" />{$t('skills.profile.next_steps')}
                </h3>
                {#if recommendation && (recommendation.scenarios.length || recommendation.courses.length)}
                  <ul class="mt-2.5 space-y-1.5">
                    {#each recommendation.scenarios as scenario (scenario.id)}
                      <li class="ui:bg-card flex items-center gap-3 rounded-lg border px-3 py-2">
                        <PhoneCallIcon size={15} class="ui:text-primary shrink-0" />
                        <a
                          href={`/lms/practice/${scenario.id}`}
                          class="min-w-0 flex-1 truncate text-sm font-medium hover:underline"
                        >
                          {scenario.title}
                        </a>
                        {#if profile.viewer.canAssignPractice}
                          {#if assignedScenarioIds.has(scenario.id)}
                            <span class="ui:text-muted-foreground shrink-0 text-xs">
                              {$t('practice.assign.assigned')}
                            </span>
                          {:else}
                            <Button
                              size="xs"
                              variant="outline"
                              loading={practiceApi.isAssigning}
                              onclick={() => assignScenario(scenario.id)}
                            >
                              {$t('practice.assign.action')}
                            </Button>
                          {/if}
                        {:else if profile.viewer.isSelf}
                          <Button href={`/lms/practice/${scenario.id}`} size="xs" variant="outline">
                            {$t('skills.journey.practice.call')}
                          </Button>
                        {/if}
                      </li>
                    {/each}
                    {#each recommendation.courses as course (course.id)}
                      <li class="ui:bg-card flex items-center gap-3 rounded-lg border px-3 py-2">
                        <BookOpenIcon size={15} class="ui:text-primary shrink-0" />
                        <a
                          href={`/lms/explore/${course.id}`}
                          class="min-w-0 flex-1 truncate text-sm font-medium hover:underline"
                        >
                          {course.title}
                        </a>
                        {#if profile.viewer.isSelf}
                          <Button href={`/lms/explore/${course.id}`} size="xs" variant="outline">
                            {$t('skills.journey.detail.open_course')}
                          </Button>
                        {/if}
                      </li>
                    {/each}
                  </ul>
                {:else}
                  <p class="ui:text-muted-foreground mt-2.5 text-sm">{$t('skills.profile.no_recommendations')}</p>
                {/if}
              </section>
            {/if}

            <section class={hasNextSteps ? '' : 'max-w-3xl'}>
              <h3 class={BLOCK_TITLE}>
                <HistoryIcon size={15} class="ui:text-muted-foreground" />{$t('skills.profile.evidence_title')}
              </h3>
              {#if ratedSources.length}
                <ul class="mt-2.5 flex flex-wrap gap-1.5" data-testid="skill-sources">
                  {#each ratedSources as source (source)}
                    <li
                      class="rounded-full px-2.5 py-1 text-xs {entry.source === source
                        ? 'ui:bg-primary/10 ui:text-primary font-medium'
                        : 'ui:bg-muted ui:text-muted-foreground'}"
                    >
                      {$t(skillSourceKey(source))} · {$t(skillLevelKey(entry.bySource[source]!.level))}
                      {#if entry.source === source && ratedSources.length > 1}
                        · {$t('skills.profile.used')}
                      {/if}
                    </li>
                  {/each}
                </ul>
                {#if status === 'UNVERIFIED'}
                  <p class="ui:text-muted-foreground mt-2 text-xs">{$t('skills.journey.detail.unverified_hint')}</p>
                {:else if ratedSources.length > 1}
                  <p class="ui:text-muted-foreground mt-2 text-xs">{$t('skills.profile.source_rule')}</p>
                {/if}
              {/if}
              {#if history.length === 0}
                <p class="ui:text-muted-foreground mt-2.5 text-sm">{$t('skills.profile.no_history')}</p>
              {:else}
                <ul class="ui:bg-card mt-2.5 divide-y rounded-lg border">
                  {#each showAllHistory ? history : history.slice(0, HISTORY_PREVIEW) as item (item.id)}
                    <li class="px-3 py-2.5">
                      <p class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span class="ui:bg-muted rounded-md px-1.5 py-0.5 font-semibold">
                          {$t(skillLevelKey(item.level))}
                        </span>
                        <span class="ui:text-muted-foreground">
                          {$t(skillSourceKey(item.source))}{item.ratedByName && item.source !== 'SELF'
                            ? ` · ${item.ratedByName}`
                            : ''}
                        </span>
                        <span class="ui:text-muted-foreground ml-auto">{calDateDiff(item.createdAt)}</span>
                      </p>
                      {#if item.scenarioTitle ?? item.courseTitle ?? item.exerciseTitle}
                        <p class="mt-1 truncate text-xs font-medium">
                          {item.scenarioTitle ?? item.courseTitle ?? item.exerciseTitle}
                        </p>
                      {/if}
                      {#if item.comment}
                        <p class="ui:text-muted-foreground mt-0.5 line-clamp-2 text-xs">{item.comment}</p>
                      {/if}
                    </li>
                  {/each}
                </ul>
                {#if history.length > HISTORY_PREVIEW}
                  <Button variant="ghost" size="xs" class="mt-1.5" onclick={() => (showAllHistory = !showAllHistory)}>
                    {showAllHistory
                      ? $t('skills.profile.history_less')
                      : $t('skills.profile.history_more', { count: history.length - HISTORY_PREVIEW })}
                  </Button>
                {/if}
              {/if}
            </section>
          </div>

          {#if neededFor.length || entry.pathNames.length || canRate}
            <div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t pt-4">
              {#if neededFor.length || entry.pathNames.length}
                <div class="space-y-1.5">
                  {#if neededFor.length}
                    <p class="flex flex-wrap items-center gap-1.5 text-xs" data-testid="skill-roles">
                      <span class="ui:text-muted-foreground mr-1">{$t('skills.profile.needed_for')}</span>
                      {#each neededFor as roleName (roleName)}
                        <span class="ui:bg-card inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1">
                          <BriefcaseIcon size={12} class="ui:text-muted-foreground" />{roleName}
                        </span>
                      {/each}
                    </p>
                  {/if}
                  {#if entry.pathNames.length}
                    <p class="flex flex-wrap items-center gap-1.5 text-xs" data-testid="skill-paths">
                      <span class="ui:text-muted-foreground mr-1">{$t('skills.profile.needed_for_paths')}</span>
                      {#each entry.pathNames as pathName (pathName)}
                        <span class="ui:bg-card inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1">
                          <RouteIcon size={12} class="ui:text-muted-foreground" />{pathName}
                        </span>
                      {/each}
                    </p>
                  {/if}
                </div>
              {/if}
              {#if canRate}
                <Button variant="outline" size="sm" class="ml-auto" onclick={() => openRating(entry)}>
                  {$t(profile.viewer.isSelf ? 'skills.rating.self_action' : 'skills.rating.manager_action')}
                </Button>
              {/if}
            </div>
          {/if}
        </div>
      {/if}
    </li>
  {/snippet}

  {#if profile.skills.length === 0}
    <Empty
      title={$t('skills.profile.empty_title')}
      description={$t('skills.profile.empty_description')}
      icon={TargetIcon}
    />
  {:else}
    {#if categoryOptions.length > 1}
      <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label={$t('skills.profile.category_filter')} data-testid="skill-category-filter">
        {#each [{ key: ALL_CATEGORIES, name: $t('skills.profile.all_categories') }, ...categoryOptions] as option (option.key)}
          <button
            type="button"
            class="rounded-full border px-3 py-1 text-xs transition-colors {categoryFilter === option.key
              ? 'ui:bg-primary ui:text-primary-foreground ui:border-primary'
              : 'ui:bg-card ui:hover:bg-muted'}"
            aria-pressed={categoryFilter === option.key}
            onclick={() => (categoryFilter = option.key)}
          >
            {option.name ?? $t('skills.library.no_category')}
          </button>
        {/each}
      </div>
    {/if}
    {#if shownRoleEntries.length}
      <section>
        <h2 class="mb-2 flex items-center gap-2 text-sm font-semibold">
          {$t('skills.profile.role_skills')}
          <Badge variant="secondary">{shownRoleEntries.length}</Badge>
        </h2>
        <ul class="ui:bg-card overflow-hidden rounded-2xl border">
          {#each shownRoleEntries as entry (entry.skill.id)}
            {@render skillRow(entry)}
          {/each}
        </ul>
      </section>
    {/if}
    {#if shownPathEntries.length}
      <section>
        <h2 class="mb-2 flex items-center gap-2 text-sm font-semibold">
          {$t('skills.profile.path_skills')}
          <Badge variant="secondary">{shownPathEntries.length}</Badge>
        </h2>
        <ul class="ui:bg-card overflow-hidden rounded-2xl border">
          {#each shownPathEntries as entry (entry.skill.id)}
            {@render skillRow(entry)}
          {/each}
        </ul>
      </section>
    {/if}
    {#if shownOtherEntries.length}
      <section>
        <h2 class="mb-2 flex items-center gap-2 text-sm font-semibold">
          {$t(
            shownRoleEntries.length || shownPathEntries.length
              ? 'skills.profile.other_skills'
              : 'skills.target.all_skills'
          )}
          <Badge variant="secondary">{shownOtherEntries.length}</Badge>
        </h2>
        <div class="space-y-4">
          {#each otherGroups as group (group.key)}
            <div>
              {#if otherGroups.length > 1 || categoryFilter === ALL_CATEGORIES}
                <h3 class="ui:text-muted-foreground mb-1.5 text-xs font-semibold tracking-wide uppercase">
                  {group.name ?? $t('skills.library.no_category')} · {group.entries.length}
                </h3>
              {/if}
              <ul class="ui:bg-card overflow-hidden rounded-2xl border">
                {#each group.entries as entry (entry.skill.id)}
                  {@render skillRow(entry)}
                {/each}
              </ul>
            </div>
          {/each}
        </div>
      </section>
    {/if}
  {/if}
</div>

{#if rating}
  {#key rating.skill.id}
    <RateSkillDialog
      bind:open={rateOpen}
      entry={rating}
      profileId={profile.employee.profileId}
      asManager={!profile.viewer.isSelf}
      onSaved={onChanged}
    />
  {/key}
{/if}
