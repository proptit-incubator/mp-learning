<script lang="ts">
  import { Button } from '@cio/ui/base/button';
  import HeadphonesIcon from '@lucide/svelte/icons/headphones';
  import UsersRoundIcon from '@lucide/svelte/icons/users-round';

  import { t } from '$lib/utils/functions/translations';
  import { calDateDiff } from '$lib/utils/functions/date';
  import { practiceApi } from '$features/practice/api/practice.svelte';
  import type { TeamSkills } from '../utils/types';
  import SkillIcon from './skill-icon.svelte';

  interface Props {
    actions: TeamSkills['actions'];
    columns: TeamSkills['columns'];
  }

  let { actions, columns }: Props = $props();

  let assigningSkillId = $state('');
  let assignedSkillIds = $state<string[]>([]);

  const iconBySkill = $derived(new Map(columns.map((column) => [column.id, column.icon])));

  async function assign(item: TeamSkills['actions']['weakSkills'][number]) {
    if (!item.scenario) return;

    assigningSkillId = item.skillId;
    const assigned = await practiceApi.assign(item.scenario.id, item.belowProfileIds, null, '');
    assigningSkillId = '';
    if (assigned !== null) assignedSkillIds = [...assignedSkillIds, item.skillId];
  }
</script>

{#if actions.weakSkills.length}
  <section class="ui:bg-card flex flex-col rounded-xl border" data-testid="team-weak-skills">
    <header class="flex items-center gap-2 px-4 pt-4">
      <UsersRoundIcon class="ui:text-primary size-4 shrink-0" />
      <h2 class="min-w-0 flex-1 truncate text-sm font-semibold">{$t('skills.team.actions.weak_title')}</h2>
      <span class="ui:bg-muted rounded-full px-2 py-0.5 text-xs font-medium tabular-nums"
        >{actions.weakSkills.length}</span
      >
    </header>
    <ul class="mt-2 divide-y px-4 pb-2">
      {#each actions.weakSkills as item (item.skillId)}
        <li class="flex items-center gap-3 py-2.5 text-sm">
          <SkillIcon icon={iconBySkill.get(item.skillId)} size={16} badge />
          <span class="min-w-0 flex-1">
            <span class="line-clamp-2 leading-5 font-medium" title={item.name}>{item.name}</span>
            <span class="ui:text-muted-foreground block truncate text-xs" title={item.scenario?.title}>
              {$t('skills.team.actions.weak_count', { below: item.belowProfileIds.length, total: item.total })}
              {#if item.scenario}· {item.scenario.title}{/if}
            </span>
          </span>
          {#if !item.scenario}
            <span class="ui:text-muted-foreground shrink-0 text-xs">{$t('skills.team.actions.no_scenario')}</span>
          {:else if assignedSkillIds.includes(item.skillId)}
            <span class="ui:text-success-foreground shrink-0 text-xs font-medium"
              >{$t('skills.team.actions.assigned')}</span
            >
          {:else}
            <Button
              size="sm"
              variant="outline"
              class="shrink-0"
              loading={assigningSkillId === item.skillId}
              onclick={() => assign(item)}
            >
              {$t('skills.team.actions.assign', { count: item.belowProfileIds.length })}
            </Button>
          {/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}

{#if actions.unreviewedCalls.length}
  <section class="ui:bg-card flex flex-col rounded-xl border" data-testid="team-unreviewed-calls">
    <header class="flex items-center gap-2 px-4 pt-4">
      <HeadphonesIcon class="ui:text-primary size-4 shrink-0" />
      <h2 class="min-w-0 flex-1 truncate text-sm font-semibold">{$t('skills.team.actions.review_title')}</h2>
      <span class="ui:bg-muted rounded-full px-2 py-0.5 text-xs font-medium tabular-nums">
        {actions.unreviewedCalls.length}
      </span>
    </header>
    <ul class="mt-2 px-2 pb-2">
      {#each actions.unreviewedCalls as call (call.id)}
        <li>
          <a
            href={`/lms/practice/calls/${call.id}`}
            class="ui:hover:bg-muted/60 flex items-center gap-3 rounded-lg px-2 py-2 text-sm"
          >
            <span class="min-w-0 flex-1">
              <span class="block truncate font-medium">{call.learnerName}</span>
              <span class="ui:text-muted-foreground block truncate text-xs" title={call.scenarioTitle}>
                {call.scenarioTitle}{call.endedAt ? ` · ${calDateDiff(call.endedAt)}` : ''}
              </span>
            </span>
            <span
              class="shrink-0 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums {call.passed
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200'}"
            >
              {$t(call.passed ? 'practice.status.passed' : 'practice.status.not_passed')} · {call.score}
            </span>
          </a>
        </li>
      {/each}
    </ul>
  </section>
{/if}
