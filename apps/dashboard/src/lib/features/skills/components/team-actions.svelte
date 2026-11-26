<script lang="ts">
  import HeadphonesIcon from '@lucide/svelte/icons/headphones';
  import UsersRoundIcon from '@lucide/svelte/icons/users-round';

  import { t } from '$lib/utils/functions/translations';
  import { calDateDiff } from '$lib/utils/functions/date';
  import { getCoachingMembers } from '../utils/coaching-assignment';
  import type { TeamSkills } from '../utils/types';
  import TeamCoachingDialog from './team-coaching-dialog.svelte';

  interface Props {
    actions: TeamSkills['actions'];
    members: TeamSkills['members'];
    isScopeCurrent: (actions: TeamSkills['actions']) => boolean;
    onAssigned?: () => void;
  }

  let { actions, members, isScopeCurrent, onAssigned }: Props = $props();
</script>

{#if actions.weakSkills.length || actions.unreviewedCalls.length}
  <section class="mb-6 grid gap-4 lg:grid-cols-2" data-testid="team-actions">
    {#if actions.weakSkills.length}
      <div class="rounded-lg border p-4">
        <h2 class="flex items-center gap-2 text-sm font-semibold">
          <UsersRoundIcon class="ui:text-primary size-4" />{$t('skills.team.actions.weak_title')}
        </h2>
        <ul class="mt-3 space-y-3">
          {#each actions.weakSkills as item (item.skillId)}
            {@const eligibleMembers = getCoachingMembers(item, members)}
            <li class="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span class="min-w-0 break-words">
                <span class="block font-medium">{item.name}</span>
                <span class="ui:text-muted-foreground block text-xs">
                  {$t('skills.team.actions.weak_count', { below: eligibleMembers.length, total: item.total })}
                  {#if item.scenario}· {item.scenario.title}{/if}
                </span>
              </span>
              {#if !item.scenario}
                <span class="ui:text-muted-foreground text-xs">{$t('skills.team.actions.no_scenario')}</span>
              {:else}
                <TeamCoachingDialog
                  {item}
                  {eligibleMembers}
                  isCurrent={() => isScopeCurrent(actions) && actions.weakSkills.includes(item)}
                  {onAssigned}
                />
              {/if}
            </li>
          {/each}
        </ul>
      </div>
    {/if}

    {#if actions.unreviewedCalls.length}
      <div class="rounded-lg border p-4">
        <h2 class="flex items-center gap-2 text-sm font-semibold">
          <HeadphonesIcon class="ui:text-primary size-4" />{$t('skills.team.actions.review_title')}
        </h2>
        <ul class="mt-3 space-y-1">
          {#each actions.unreviewedCalls as call (call.id)}
            <li>
              <a
                href={`/lms/practice/calls/${call.id}`}
                class="ui:hover:bg-muted/60 flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm"
              >
                <span class="min-w-0">
                  <span class="block truncate font-medium">{call.learnerName}</span>
                  <span class="ui:text-muted-foreground block truncate text-xs">
                    {call.scenarioTitle}{call.endedAt ? ` · ${calDateDiff(call.endedAt)}` : ''}
                  </span>
                </span>
                <span class="shrink-0 text-xs {call.passed ? 'ui:text-success-foreground' : 'ui:text-warning-foreground'}">
                  {$t(call.passed ? 'practice.status.passed' : 'practice.status.not_passed')} · {call.score}
                </span>
              </a>
            </li>
          {/each}
        </ul>
      </div>
    {/if}
  </section>
{/if}
