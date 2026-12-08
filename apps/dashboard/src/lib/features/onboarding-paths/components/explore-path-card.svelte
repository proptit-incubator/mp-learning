<script lang="ts">
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import BriefcaseIcon from '@lucide/svelte/icons/briefcase';
  import SparklesIcon from '@lucide/svelte/icons/sparkles';
  import TargetIcon from '@lucide/svelte/icons/target';
  import UsersRoundIcon from '@lucide/svelte/icons/users-round';

  import { t } from '$lib/utils/functions/translations';
  import type { ExploredOnboardingPath } from '../utils/types';

  interface Props {
    path: ExploredOnboardingPath;
    isJoining: boolean;
    disabled: boolean;
    onjoin: (pathId: string) => void;
  }

  let { path, isJoining, disabled, onjoin }: Props = $props();
</script>

<article class="ui:bg-card flex flex-col rounded-2xl border p-5" data-testid="explore-onboarding-path-card">
  <div class="flex flex-wrap items-center gap-2">
    <Badge variant="outline">{$t(`onboarding_paths.kinds.${path.kind}`)}</Badge>
    {#if path.isRecommended}
      <Badge variant="success">
        <SparklesIcon />
        {$t('onboarding_paths.explore.recommended')}
      </Badge>
    {/if}
  </div>
  <h3 class="mt-2 text-base font-semibold">{path.title}</h3>
  {#if path.description}
    <p class="ui:text-muted-foreground mt-1 line-clamp-2 text-sm">{path.description}</p>
  {/if}
  <div class="ui:text-muted-foreground mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
    {#if path.jobRoleName}
      <span class="inline-flex items-center gap-1.5"><BriefcaseIcon size={13} />{path.jobRoleName}</span>
    {/if}
    <span class="inline-flex items-center gap-1.5">
      <BookOpenIcon size={13} />{$t('onboarding_paths.explore.course_count', { count: path.courseCount })}
    </span>
    {#if path.skillCount}
      <span class="inline-flex items-center gap-1.5">
        <TargetIcon size={13} />{$t('onboarding_paths.explore.skill_count', { count: path.skillCount })}
      </span>
    {/if}
    <span class="inline-flex items-center gap-1.5">
      <UsersRoundIcon size={13} />{$t('onboarding_paths.explore.member_count', { count: path.memberCount })}
    </span>
  </div>
  <div class="flex-1"></div>
  <div class="mt-4 flex justify-end">
    <Button size="sm" loading={isJoining} {disabled} onclick={() => onjoin(path.id)} data-testid="onboarding-path-join">
      {$t('onboarding_paths.explore.join')}
    </Button>
  </div>
</article>
