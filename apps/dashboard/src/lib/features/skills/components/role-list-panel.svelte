<script lang="ts">
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { Progress } from '@cio/ui/base/progress';
  import { Empty } from '@cio/ui/custom/empty';
  import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
  import BriefcaseIcon from '@lucide/svelte/icons/briefcase';
  import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
  import TargetIcon from '@lucide/svelte/icons/target';

  import { t } from '$lib/utils/functions/translations';
  import type { SkillProfile } from '../utils/types';
  import JobRoleFacts from './job-role-facts.svelte';
  import JobRoleImage from './job-role-image.svelte';
  import SkillIcon from './skill-icon.svelte';

  interface Props {
    profile: SkillProfile;
    onPickTarget: (jobRoleId: string) => void;
  }

  let { profile, onPickTarget }: Props = $props();

  const skillIconById = $derived(new Map(profile.pathSkills.map((skill) => [skill.id, skill.icon])));
</script>

{#if profile.rolePaths.length === 0}
  <Empty
    title={$t('skills.journey.list.empty_title')}
    description={$t('skills.journey.list.empty_description')}
    icon={BriefcaseIcon}
  />
{:else}
  <ul class="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="role-list">
    {#each profile.rolePaths as path (path.id)}
      {@const total = path.skillIds.length}
      {@const proven = path.provenSkillIds.length}
      <li
        class="ui:bg-card flex flex-col gap-3.5 rounded-2xl border p-5 {path.isCurrent
          ? 'ui:border-primary ui:ring-primary/15 ring-2'
          : ''}"
      >
        <div class="flex items-start justify-between gap-2">
          <JobRoleImage imageUrl={path.imageUrl} size={44} />
          {#if path.isCurrent}
            <Badge variant="secondary" class="shrink-0">{$t('skills.target.badge')}</Badge>
          {/if}
        </div>
        <div class="space-y-1">
          <h2 class="text-base leading-snug font-semibold text-balance">{path.name}</h2>
          {#if path.description}
            <p class="ui:text-muted-foreground line-clamp-2 text-sm">{path.description}</p>
          {/if}
        </div>
        <JobRoleFacts
          salaryMin={path.salaryMin}
          salaryMax={path.salaryMax}
          jdFileKey={path.jdFileKey}
          jdFileName={path.jdFileName}
        />
        <div class="flex flex-wrap items-center gap-1" aria-hidden="true">
          {#each path.skillIds as skillId (skillId)}
            <SkillIcon
              icon={skillIconById.get(skillId)}
              size={13}
              badge
              class={path.provenSkillIds.includes(skillId) ? '' : 'opacity-30 grayscale'}
            />
          {/each}
        </div>
        <div class="mt-auto space-y-2">
          <Progress value={(proven / total) * 100} class="h-1.5" />
          <p class="text-xs">
            {#if path.readiness === 'READY'}
              <span class="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-300">
                <CircleCheckIcon size={13} aria-hidden="true" />{$t('skills.profile.paths.ready')}
              </span>
            {:else if path.readiness === 'UNVERIFIED'}
              <span class="text-amber-600">{$t('skills.profile.paths.unverified')}</span>
            {:else}
              <span class="font-medium">{$t('skills.journey.list.progress', { proven, total })}</span>
            {/if}
          </p>
        </div>
        <Button
          href={`/lms/skills/roles/${path.id}`}
          variant={path.isCurrent ? 'default' : 'outline'}
          testId="role-open"
        >
          {$t(path.isCurrent ? 'skills.journey.list.continue' : 'skills.journey.list.open')}
          <ArrowRightIcon class="size-4" />
        </Button>
        {#if !path.isCurrent}
          <Button variant="ghost" size="sm" onclick={() => onPickTarget(path.id)} testId="role-set-target">
            <TargetIcon class="size-4" />{$t('skills.target.set_as_target')}
          </Button>
        {/if}
      </li>
    {/each}
  </ul>
{/if}
