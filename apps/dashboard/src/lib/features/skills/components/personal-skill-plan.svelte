<script lang="ts">
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import TargetIcon from '@lucide/svelte/icons/target';
  import PhoneCallIcon from '@lucide/svelte/icons/phone-call';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import { t } from '$lib/utils/functions/translations';
  import { skillLevelKey, skillSourceKey } from '../utils/skill-levels';
  import type { PersonalSkillPlan, SkillProfile } from '../utils/types';
  import SkillIcon from './skill-icon.svelte';
  import SkillLevelMeter from './skill-level-meter.svelte';
  import PersonalSkillTargetDate from './personal-skill-target-date.svelte';

  interface Props {
    profile: SkillProfile;
    plan: PersonalSkillPlan | null;
    loading: boolean;
    errorKey: string;
    pendingSkillId: string | null;
    savingTargetDate: boolean;
    onRetry: () => void;
    onRemove: (skillId: string) => void;
    onSetTargetDate: (skillId: string, targetDate: string | null) => Promise<string | null>;
  }

  let {
    profile,
    plan,
    loading,
    errorKey,
    pendingSkillId,
    savingTargetDate,
    onRetry,
    onRemove,
    onSetTargetDate
  }: Props = $props();
  let now = $state(new Date());
  const entriesBySkill = $derived(new Map(profile.skills.map((entry) => [entry.skill.id, entry])));
  const recommendationsBySkill = $derived(new Map(profile.recommendations.map((item) => [item.skillId, item])));

  $effect(() => {
    const timer = setInterval(() => (now = new Date()), 60_000);
    return () => clearInterval(timer);
  });
</script>

<section
  class="ui:bg-card ui:border-primary/25 space-y-4 rounded-2xl border p-5"
  aria-labelledby="personal-plan-title"
  aria-busy={loading || pendingSkillId !== null}
>
  <div class="flex flex-wrap items-start justify-between gap-3">
    <div class="min-w-0 flex-1">
      <h2 id="personal-plan-title" class="flex items-center gap-2 text-lg font-semibold">
        <TargetIcon size={20} class="ui:text-primary shrink-0" />{$t('skills.plan.title')}
      </h2>
      <p class="ui:text-muted-foreground mt-1 max-w-2xl text-sm">{$t('skills.plan.description')}</p>
    </div>
    {#if plan}
      <Badge variant="secondary" class="shrink-0"
        >{$t('skills.plan.count', { count: plan.items.length, limit: plan.limit })}</Badge
      >
    {/if}
  </div>

  {#if !plan && loading}
    <Skeleton class="h-24 w-full rounded-xl" />
  {:else if !plan}
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm">
      <p role="status">{$t(errorKey)}</p>
      {#if errorKey !== 'skills.plan.unavailable'}
        <Button variant="outline" onclick={onRetry} class="min-h-11">{$t('skills.plan.retry')}</Button>
      {/if}
    </div>
  {:else if !plan.items.length}
    <div class="ui:bg-muted/30 rounded-xl border border-dashed p-4">
      <p class="font-medium">{$t('skills.plan.empty_title')}</p>
      <p class="ui:text-muted-foreground mt-1 text-sm">
        {$t(profile.skills.length ? 'skills.plan.empty_hint' : 'skills.plan.no_skills')}
      </p>
    </div>
  {:else}
    <ul class="grid gap-3 lg:grid-cols-2">
      {#each plan.items as item (item.skillId)}
        {@const entry = entriesBySkill.get(item.skillId)}
        {@const scenario = recommendationsBySkill.get(item.skillId)?.scenarios[0]}
        <li class="flex min-w-0 flex-col gap-3 rounded-xl border p-4">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="flex min-w-0 flex-1 items-center gap-2">
              <SkillIcon icon={item.icon} badge />
              <p class="min-w-0 font-semibold break-words">{item.name}</p>
            </div>
            <Button
              size="sm"
              variant="outline"
              class="min-h-11"
              disabled={loading || pendingSkillId !== null}
              loading={pendingSkillId === item.skillId && !savingTargetDate}
              aria-label={$t('skills.plan.remove_skill', { skill: item.name })}
              onclick={() => onRemove(item.skillId)}>{$t('skills.plan.remove')}</Button
            >
          </div>
          {#if item.status !== 'ACTIVE'}
            <p class="ui:text-muted-foreground text-sm">{$t('skills.plan.archived')}</p>
          {:else}
            <div class="space-y-1 text-sm">
              {#if entry?.targetLevel}
                <p class="ui:text-muted-foreground text-xs">
                  {$t('skills.plan.role_target', { level: $t(skillLevelKey(entry.targetLevel)) })}
                </p>
                {#if entry.level !== null && entry.source}
                  <SkillLevelMeter level={entry.level} targetLevel={entry.targetLevel} />
                  <p class="ui:text-muted-foreground text-xs">
                    {$t('skills.plan.rating_source', { source: $t(skillSourceKey(entry.source)) })}
                  </p>
                {:else}
                  <p class="ui:text-muted-foreground">{$t('skills.levels.none')}</p>
                {/if}
              {:else}
                <p class="ui:text-muted-foreground">{$t('skills.plan.no_role_target')}</p>
              {/if}
            </div>
            <PersonalSkillTargetDate
              skillId={item.skillId}
              targetDate={item.targetDate}
              {now}
              disabled={loading || pendingSkillId !== null}
              onSave={(targetDate) => onSetTargetDate(item.skillId, targetDate)}
            />
            <div class="mt-auto flex flex-wrap items-center gap-2">
              {#if scenario}
                <a
                  href={`/lms/practice/${scenario.id}`}
                  class="ui:text-primary inline-flex min-h-11 items-center gap-2 text-sm font-medium underline-offset-4 hover:underline"
                >
                  <PhoneCallIcon size={16} class="shrink-0" />{$t('skills.plan.practice', { title: scenario.title })}
                </a>
              {/if}
              <a
                href={`/lms/explore?skill=${item.skillId}`}
                class="ui:text-primary inline-flex min-h-11 items-center gap-2 text-sm font-medium underline-offset-4 hover:underline"
              >
                <BookOpenIcon size={16} class="shrink-0" />{$t('learning_discovery.browse_for_skill')}
              </a>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
    {#if plan.items.length >= plan.limit}
      <p class="ui:text-muted-foreground text-sm">{$t('skills.plan.full')}</p>
    {/if}
  {/if}
</section>
