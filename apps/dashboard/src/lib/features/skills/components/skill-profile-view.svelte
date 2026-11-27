<script lang="ts">
  import { untrack } from 'svelte';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { Progress } from '@cio/ui/base/progress';
  import { Empty } from '@cio/ui/custom/empty';
  import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
  import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
  import PhoneCallIcon from '@lucide/svelte/icons/phone-call';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import BriefcaseIcon from '@lucide/svelte/icons/briefcase';
  import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
  import LockOpenIcon from '@lucide/svelte/icons/lock-open';
  import TargetIcon from '@lucide/svelte/icons/target';
  import PlusIcon from '@lucide/svelte/icons/plus';
  import { SKILL_RATING_SOURCES } from '@cio/utils/validation/skills';

  import { t } from '$lib/utils/functions/translations';
  import { calDateDiff } from '$lib/utils/functions/date';
  import { skillLevelKey, skillSourceKey } from '../utils/skill-levels';
  import type { PersonalSkillPlan, SkillProfile, SkillProfileEntry } from '../utils/types';
  import { practiceApi } from '$features/practice/api/practice.svelte';
  import JobRoleFacts from './job-role-facts.svelte';
  import JobRoleImage from './job-role-image.svelte';
  import RateSkillDialog from './rate-skill-dialog.svelte';
  import SkillIcon from './skill-icon.svelte';
  import SkillLevelMeter from './skill-level-meter.svelte';

  interface Props {
    profile: SkillProfile;
    onChanged: () => void;
    personalPlan?: PersonalSkillPlan | null;
    planBusy?: boolean;
    onAddToPlan?: (skillId: string) => void;
  }

  let { profile, onChanged, personalPlan = null, planBusy = false, onAddToPlan }: Props = $props();

  let expanded = $state<string | null>(
    untrack(() => profile.skills.find((entry) => entry.inRole && (entry.gap ?? 0) > 0)?.skill.id ?? null)
  );
  let rating = $state<SkillProfileEntry | null>(null);
  let rateOpen = $state(false);

  const roleEntries = $derived(profile.skills.filter((entry) => entry.inRole));
  const otherEntries = $derived(profile.skills.filter((entry) => !entry.inRole));
  const progress = $derived(
    profile.summary.roleSkills ? Math.round((profile.summary.metTarget / profile.summary.roleSkills) * 100) : 0
  );
  const counts = $derived({
    met: roleEntries.filter((entry) => entry.gap === 0).length,
    below: roleEntries.filter((entry) => entry.level !== null && (entry.gap ?? 0) > 0).length,
    unrated: roleEntries.filter((entry) => entry.level === null).length
  });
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

  function openRating(entry: SkillProfileEntry) {
    rating = entry;
    rateOpen = true;
  }

  function historyFor(skillId: string) {
    return profile.history.filter((item) => item.skillId === skillId).slice(0, 6);
  }
</script>

<div class="space-y-6">
  <section class="ui:bg-card grid gap-4 rounded-2xl border p-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
    <div class="min-w-0">
      <p class="ui:text-muted-foreground text-xs tracking-wide uppercase">{$t('skills.profile.role')}</p>
      <p class="text-lg font-semibold">{profile.jobRole?.name ?? $t('skills.profile.no_role')}</p>
      {#if profile.jobRole?.description}
        <p class="ui:text-muted-foreground mt-1 max-w-2xl text-sm">{profile.jobRole.description}</p>
      {/if}
      {#if !profile.jobRole}
        <p class="ui:text-muted-foreground mt-2 text-sm">{$t('skills.profile.no_role_hint')}</p>
      {/if}
      {#if profile.summary.roleSkills}
        <div class="mt-3 max-w-md">
          <p class="text-sm">
            {$t('skills.profile.met_target', { met: profile.summary.metTarget, total: profile.summary.roleSkills })}
          </p>
          <Progress value={progress} class="mt-2 h-2" />
        </div>
      {/if}
    </div>
    {#if profile.summary.roleSkills}
      <dl class="grid grid-cols-3 gap-2 text-center">
        <div class="rounded-xl bg-emerald-50 px-4 py-2.5 dark:bg-emerald-950/30">
          <dt class="ui:text-muted-foreground text-[11px]">{$t('skills.team.legend.met')}</dt>
          <dd class="text-xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">{counts.met}</dd>
        </div>
        <div class="rounded-xl bg-amber-50 px-4 py-2.5 dark:bg-amber-950/30">
          <dt class="ui:text-muted-foreground text-[11px]">{$t('skills.profile.below_target')}</dt>
          <dd class="text-xl font-semibold tabular-nums text-amber-700 dark:text-amber-300">{counts.below}</dd>
        </div>
        <div class="ui:bg-muted rounded-xl px-4 py-2.5">
          <dt class="ui:text-muted-foreground text-[11px]">{$t('skills.team.legend.none')}</dt>
          <dd class="text-xl font-semibold tabular-nums">{counts.unrated}</dd>
        </div>
      </dl>
    {/if}
  </section>

  {#if profile.viewer.isSelf && counts.below + counts.unrated > 0}
    <a
      href="/lms/practice"
      class="ui:border-primary/25 ui:bg-primary/5 ui:hover:bg-primary/10 flex items-center justify-between gap-3 rounded-2xl border px-5 py-3 text-sm"
    >
      <span>{$t('skills.profile.practice_cta', { count: counts.below + counts.unrated })}</span>
      <span class="ui:text-primary inline-flex shrink-0 items-center gap-1 font-medium">
        {$t('skills.profile.practice_cta_action')}<ArrowRightIcon size={14} />
      </span>
    </a>
  {/if}

  {#if profile.rolePaths.length}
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
            data-testid="role-skill-target"
            data-attainment={path.readiness}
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
            <div class="mt-2 min-w-0 space-y-1 text-xs">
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
              {/if}
              {#if path.targetEvidenceSources.length}
                <p class="ui:text-muted-foreground" data-testid="role-skill-evidence">
                  {$t('skills.profile.paths.evidence', {
                    sources: path.targetEvidenceSources.map((source) => $t(skillSourceKey(source))).join(', ')
                  })}
                </p>
              {/if}
              {#if path.unratedSkillIds.length}
                <p class="ui:text-muted-foreground break-words">
                  {$t('skills.profile.paths.unrated', {
                    skills: path.unratedSkillIds.map((skillId) => pathSkillById.get(skillId)?.name ?? '').join(', ')
                  })}
                </p>
              {/if}
              {#if path.belowTargetSkillIds.length}
                <p class="ui:text-muted-foreground break-words">
                  {$t('skills.profile.paths.below', {
                    skills: path.belowTargetSkillIds.map((skillId) => pathSkillById.get(skillId)?.name ?? '').join(', ')
                  })}
                </p>
              {/if}
            </div>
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
    <li class="border-t first:border-t-0">
      <div class="flex flex-wrap items-center gap-3 px-4 py-3">
        <button
          type="button"
          class="flex min-w-0 flex-1 items-center gap-2 text-left"
          aria-expanded={isOpen}
          onclick={() => (expanded = isOpen ? null : entry.skill.id)}
        >
          <ChevronDownIcon size={16} class="shrink-0 transition-transform {isOpen ? 'rotate-180' : ''}" />
          <SkillIcon icon={entry.skill.icon} badge />
          <span class="min-w-0">
            <span class="block truncate font-medium">{entry.skill.name}</span>
            <span class="ui:text-muted-foreground block truncate text-xs">
              {entry.skill.category}{entry.isCore ? ` · ${$t('skills.profile.core')}` : ''}
            </span>

          </span>
        </button>
        <div class="flex w-56 flex-col items-start gap-1">
          <SkillLevelMeter level={entry.level} targetLevel={entry.targetLevel} />
          {#if entry.targetLevel}
            <span class="ui:text-muted-foreground text-[11px]">
              {$t('practice.my_skills.target', { level: $t(skillLevelKey(entry.targetLevel)) })}{entry.source
                ? ` · ${$t(skillSourceKey(entry.source))}`
                : ''}
            </span>
          {/if}
          {#if entry.practiceEvidence && (!entry.practiceEvidence.qualifies || entry.source === 'PRACTICE')}
            <span class="ui:text-muted-foreground text-[11px]">
              {$t(entry.practiceEvidence.qualifies ? 'learning_coach.evidence_ready' : 'learning_coach.evidence_progress', {
                samples: entry.practiceEvidence.samples,
                scenarios: entry.practiceEvidence.scenarios
              })}
            </span>
          {/if}
        </div>
        {#if canRate}
          <Button variant="outline" size="sm" onclick={() => openRating(entry)}>
            {$t(profile.viewer.isSelf ? 'skills.rating.self_action' : 'skills.rating.manager_action')}
          </Button>
        {/if}
        {#if profile.viewer.isSelf && personalPlan && onAddToPlan}
          {#if personalPlan.items.some((item) => item.skillId === entry.skill.id)}
            <Badge variant="secondary"><CircleCheckIcon size={14} />{$t('skills.plan.in_plan')}</Badge>
          {:else}
            <Button
              variant="secondary"
              size="sm"
              class="min-h-11"
              disabled={planBusy || personalPlan.items.length >= personalPlan.limit}
              aria-label={$t('skills.plan.add_skill', { skill: entry.skill.name })}
              onclick={() => onAddToPlan?.(entry.skill.id)}
            >
              <PlusIcon size={16} />{$t('skills.plan.add')}
            </Button>
          {/if}
        {/if}
      </div>

      {#if isOpen}
        <div class="ui:bg-muted/30 grid gap-4 px-4 py-4 text-sm md:grid-cols-2">
          <div class="space-y-3">
            {#if profile.learningPilot && profile.viewer.isSelf}
              <Button href={`/lms/coach?skill=${entry.skill.id}`} size="sm" variant="outline">
                {$t('learning_coach.open_for_skill')}
              </Button>
            {/if}
            {#if entry.skill.description}
              <p>{entry.skill.description}</p>
            {/if}
            {#if rolesBySkill[entry.skill.id]}
              <div data-testid="skill-roles">
                <p class="mb-1 text-xs font-medium">{$t('skills.profile.paths.title')}</p>
                <ul class="flex flex-wrap gap-1.5">
                  {#each rolesBySkill[entry.skill.id] as roleName (roleName)}
                    <li class="ui:bg-primary/10 ui:text-primary inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium">
                      <BriefcaseIcon size={12} />{roleName}
                    </li>
                  {/each}
                </ul>
              </div>
            {/if}
            <div>
              <p class="mb-1 text-xs font-medium">{$t('skills.profile.by_source')}</p>
              <ul class="space-y-1">
                {#each SKILL_RATING_SOURCES as source (source)}
                  {@const value = entry.bySource[source]}
                  <li class="flex items-center justify-between gap-2">
                    <span class={entry.source === source ? 'font-medium' : 'ui:text-muted-foreground'}>
                      {$t(skillSourceKey(source))}{entry.source === source ? ` · ${$t('skills.profile.used')}` : ''}
                    </span>
                    {#if value}
                      <span class="tabular-nums">{$t(skillLevelKey(value.level))}</span>
                    {:else}
                      <span class="ui:text-muted-foreground">—</span>
                    {/if}
                  </li>
                {/each}
              </ul>
              <p class="ui:text-muted-foreground mt-2 text-xs">{$t('skills.profile.source_rule')}</p>
            </div>
            {#if entry.targetLevel && entry.skill.levelDescriptors[entry.targetLevel - 1]}
              <div>
                <p class="mb-1 text-xs font-medium">
                  {$t('skills.profile.target_looks_like', { level: $t(skillLevelKey(entry.targetLevel)) })}
                </p>
                <p class="ui:text-muted-foreground">{entry.skill.levelDescriptors[entry.targetLevel - 1]}</p>
              </div>
            {/if}
          </div>

          <div class="space-y-3">
            {#if recommendation && (recommendation.scenarios.length || recommendation.courses.length)}
              <div>
                <p class="mb-1 text-xs font-medium">{$t('skills.profile.next_steps')}</p>
                <ul class="space-y-1">
                  {#each recommendation.scenarios as scenario (scenario.id)}
                    <li class="flex items-center justify-between gap-2">
                      <a href={`/lms/practice/${scenario.id}`} class="inline-flex items-center gap-2 hover:underline">
                        <PhoneCallIcon size={14} class="ui:text-primary shrink-0" />{scenario.title}
                      </a>
                      {#if profile.viewer.canAssignPractice}
                        {#if assignedScenarioIds.has(scenario.id)}
                          <span class="ui:text-muted-foreground shrink-0 text-xs">{$t('practice.assign.assigned')}</span>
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
                      {/if}
                    </li>
                  {/each}
                  {#each recommendation.courses as course (course.id)}
                    <li>
                      <a href={`/lms/explore/${course.id}`} class="inline-flex items-center gap-2 hover:underline">
                        <BookOpenIcon size={14} class="ui:text-primary shrink-0" />{course.title}
                      </a>
                    </li>
                  {/each}
                </ul>
              </div>
            {:else if (entry.gap ?? 0) > 0}
              <p class="ui:text-muted-foreground text-xs">{$t('skills.profile.no_recommendations')}</p>
            {/if}

            <a class="ui:text-primary inline-flex text-xs underline" href={'/lms/explore?skill=' + entry.skill.id}>
              {$t('learning_discovery.browse_for_skill')}
            </a>
            <div>
              <p class="mb-1 text-xs font-medium">{$t('skills.profile.history')}</p>
              {#if historyFor(entry.skill.id).length === 0}
                <p class="ui:text-muted-foreground text-xs">{$t('skills.profile.no_history')}</p>
              {:else}
                <ul class="space-y-2">
                  {#each historyFor(entry.skill.id) as item (item.id)}
                    <li class="text-xs">
                      <span class="font-medium">{$t(skillLevelKey(item.level))}</span>
                      · {$t(skillSourceKey(item.source))}
                      {#if item.ratedByName && item.source !== 'SELF'}· {item.ratedByName}{/if}
                      · <span class="ui:text-muted-foreground">{calDateDiff(item.createdAt)}</span>
                      {#if item.scenarioTitle}
                        <span class="ui:text-muted-foreground block">{item.scenarioTitle}</span>
                      {/if}
                      {#if item.comment}
                        <span class="ui:text-muted-foreground block italic">{item.comment}</span>
                      {/if}
                    </li>
                  {/each}
                </ul>
              {/if}
            </div>
          </div>
        </div>
      {/if}
    </li>
  {/snippet}

  {#if profile.skills.length === 0}
    <Empty title={$t('skills.profile.empty_title')} description={$t('skills.profile.empty_description')} icon={TargetIcon} />
  {:else}
    {#if roleEntries.length}
      <section>
        <h2 class="mb-2 text-sm font-semibold">{$t('skills.profile.role_skills')}</h2>
        <ul class="ui:bg-card overflow-hidden rounded-2xl border">
          {#each roleEntries as entry (entry.skill.id)}
            {@render skillRow(entry)}
          {/each}
        </ul>
      </section>
    {/if}
    {#if otherEntries.length}
      <section>
        <h2 class="mb-2 flex items-center gap-2 text-sm font-semibold">
          {$t('skills.profile.other_skills')}<Badge variant="secondary">{otherEntries.length}</Badge>
        </h2>
        <ul class="rounded-lg border">
          {#each otherEntries as entry (entry.skill.id)}
            {@render skillRow(entry)}
          {/each}
        </ul>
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
