<script lang="ts">
  import { untrack } from 'svelte';
  import * as Page from '@cio/ui/base/page';
  import * as Select from '@cio/ui/base/select';
  import * as Field from '@cio/ui/base/field';
  import { Button } from '@cio/ui/base/button';
  import { Badge } from '@cio/ui/base/badge';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
  import HistoryIcon from '@lucide/svelte/icons/history';
  import { SKILL_RATING_SOURCES } from '@cio/utils/validation/skills';
  import { currentOrg } from '$lib/utils/store/org';
  import { profile } from '$lib/utils/store/user';
  import { locale, t } from '$lib/utils/functions/translations';
  import { SkillAssessmentHistoryApi } from '../api/assessment-history.svelte';
  import { skillLevelKey, skillSourceKey } from '../utils/skill-levels';

  const api = new SkillAssessmentHistoryApi();
  const activeScope = $derived(Boolean($currentOrg.id && $profile.id && api.organizationId === $currentOrg.id && api.profileId === $profile.id));
  const data = $derived(activeScope ? api.data : null);
  const skills = $derived(activeScope ? api.skills : []);
  const dateFormatter = $derived(new Intl.DateTimeFormat($locale || 'vi', {
    dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh'
  }));

  $effect(() => {
    const organizationId = $currentOrg.id;
    const profileId = $profile.id ?? '';
    untrack(() => api.loadScope(organizationId, profileId));
    return () => api.cancel();
  });
</script>

<svelte:head>
  <title>{$t('skills.assessment_history.title')}</title>
</svelte:head>

<Page.Root class="mx-auto w-full max-w-4xl min-w-0" data-testid="skill-assessment-history">
  <Page.Header>
    <Page.HeaderContent>
      <Button href="/lms/skills" variant="ghost" size="sm" class="-ml-2 min-h-10 w-fit">
        <ArrowLeftIcon aria-hidden="true" />{$t('skills.my.title')}
      </Button>
      <Page.Title>{$t('skills.assessment_history.title')}</Page.Title>
      <Page.Subtitle>{$t('skills.assessment_history.subtitle')}</Page.Subtitle>
    </Page.HeaderContent>
  </Page.Header>
  <Page.Body>
    {#snippet child()}
      <div class="ui:bg-card min-w-0 space-y-4 rounded-xl border p-4 sm:p-5">
        <div class="grid min-w-0 gap-3 sm:grid-cols-2">
          <Field.Field class="min-w-0">
            <Field.Label for="assessment-history-skill">{$t('skills.assessment_history.skill')}</Field.Label>
            <Select.Root type="single" value={activeScope ? api.skillId : 'all'} onValueChange={(value) => api.setSkill(value)} disabled={!activeScope}>
              <Select.Trigger id="assessment-history-skill" class="ui:w-full ui:max-w-none min-h-11" data-testid="assessment-history-skill">
                <span class="truncate">{skills.find((skill) => skill.id === api.skillId)?.name ?? $t('skills.assessment_history.all_skills')}</span>
              </Select.Trigger>
              <Select.Content>
                <Select.Item value="all">{$t('skills.assessment_history.all_skills')}</Select.Item>
                {#each skills as skill (skill.id)}
                  <Select.Item value={skill.id}>{skill.name}{skill.status === 'ARCHIVED' ? ` · ${$t('skills.library.archived')}` : ''}</Select.Item>
                {/each}
              </Select.Content>
            </Select.Root>
          </Field.Field>
          <Field.Field class="min-w-0">
            <Field.Label for="assessment-history-source">{$t('skills.assessment_history.source')}</Field.Label>
            <Select.Root type="single" value={activeScope ? api.source : 'all'} onValueChange={(value) => api.setSource(value)} disabled={!activeScope}>
              <Select.Trigger id="assessment-history-source" class="ui:w-full ui:max-w-none min-h-11" data-testid="assessment-history-source">
                {activeScope && api.source !== 'all' ? $t(skillSourceKey(api.source)) : $t('skills.assessment_history.all_sources')}
              </Select.Trigger>
              <Select.Content>
                <Select.Item value="all">{$t('skills.assessment_history.all_sources')}</Select.Item>
                {#each SKILL_RATING_SOURCES as source (source)}
                  <Select.Item value={source} data-testid={`assessment-history-source-${source}`}>{$t(skillSourceKey(source))}</Select.Item>
                {/each}
              </Select.Content>
            </Select.Root>
          </Field.Field>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="ui:text-muted-foreground text-xs">{$t('skills.assessment_history.newest_first')}</p>
          <Button variant="outline" size="sm" class="min-h-10" disabled={!activeScope || (api.skillId === 'all' && api.source === 'all')} onclick={() => api.clearFilters()}>
            {$t('skills.assessment_history.clear_filters')}
          </Button>
        </div>
      </div>

      <section class="ui:bg-card mt-4 min-w-0 rounded-xl border" aria-busy={!data && !(activeScope && api.failed)}>
        {#if activeScope && api.failed}
          <div class="space-y-3 p-5" role="alert">
            <p class="text-sm">{$t('skills.assessment_history.load_failed')}</p>
            <div class="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" class="min-h-11" onclick={() => api.loadPage()}>{$t('skills.plan.retry')}</Button>
              <Button variant="ghost" size="sm" class="min-h-11" onclick={() => api.clearFilters()}>{$t('skills.assessment_history.start_over')}</Button>
            </div>
          </div>
        {:else if !data}
          <div class="space-y-3 p-4" role="status" aria-label={$t('skills.assessment_history.loading')}>
            {#each [0, 1, 2] as index (index)}
              <Skeleton class="h-20 w-full rounded-lg" />
            {/each}
          </div>
        {:else}
          {#if data.items.length === 0}
            <div class="grid justify-items-center gap-3 px-5 py-12 text-center" role="status">
              <HistoryIcon class="ui:text-muted-foreground size-9" aria-hidden="true" />
              <h2 class="font-semibold">{$t('skills.assessment_history.empty_title')}</h2>
              <p class="ui:text-muted-foreground max-w-sm text-sm">{$t('skills.assessment_history.empty_description')}</p>
            </div>
          {:else}
            <ul class="divide-y" data-testid="assessment-history-list">
              {#each data.items as item (item.id)}
                <li class="grid min-w-0 gap-2 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center sm:px-5" data-testid="assessment-history-row" data-rating-id={item.id} data-source={item.source}>
                  <div class="min-w-0 space-y-1">
                    <h2 class="font-medium break-words">{item.skillName}</h2>
                    {#if item.skillStatus === 'ARCHIVED'}
                      <span class="ui:text-muted-foreground text-xs">{$t('skills.library.archived')}</span>
                    {/if}
                    <p class="ui:text-muted-foreground text-sm">{$t(skillSourceKey(item.source))}</p>
                  </div>
                  <div class="min-w-0">
                    <Badge variant="secondary" class="whitespace-normal">{$t('skills.assessment_history.level', { number: item.level, level: $t(skillLevelKey(item.level)) })}</Badge>
                  </div>
                  <time class="ui:text-muted-foreground text-xs tabular-nums sm:text-right" datetime={new Date(item.createdAt).toISOString()}>
                    {dateFormatter.format(new Date(item.createdAt))}
                  </time>
                </li>
              {/each}
            </ul>
          {/if}
          {#if api.page > 1 || data.nextCursor}
            <nav class="flex flex-wrap items-center justify-between gap-2 border-t p-4" aria-label={$t('skills.assessment_history.pagination')}>
              <Button variant="outline" size="sm" class="min-h-11" disabled={api.page === 1} onclick={() => api.previous()} testId="assessment-history-previous">{$t('skills.assessment_history.previous')}</Button>
              <span class="ui:text-muted-foreground text-sm tabular-nums" aria-live="polite">{$t('skills.assessment_history.page', { page: api.page })}</span>
              <Button variant="outline" size="sm" class="min-h-11" disabled={!data.nextCursor} onclick={() => api.next()} testId="assessment-history-next">{$t('skills.assessment_history.next')}</Button>
            </nav>
          {/if}
        {/if}
      </section>
    {/snippet}
  </Page.Body>
</Page.Root>
