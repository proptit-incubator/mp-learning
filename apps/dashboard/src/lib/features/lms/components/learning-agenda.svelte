<script lang="ts">
  import { untrack } from 'svelte';
  import { Button } from '@cio/ui/base/button';
  import { Badge } from '@cio/ui/base/badge';
  import CalendarDays from '@lucide/svelte/icons/calendar-days';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import { locale, t } from '$lib/utils/functions/translations';
  import { currentOrg } from '$lib/utils/store/org';
  import { profile } from '$lib/utils/store/user';
  import { MyPracticeAssignmentsApi } from '$features/practice/api/my-practice-assignments.svelte';
  import type { MyPracticeAssignments } from '$features/practice/utils/types';
  import { AgendaPathsApi } from '../api/agenda-paths.svelte';
  import { AgendaSessionsApi } from '../api/agenda-sessions.svelte';
  import PersonalSkillAgenda from './personal-skill-agenda.svelte';
  import { AGENDA_GROUPS, AGENDA_PRACTICE_LIMIT, getVietnamDate, groupLearningAgenda } from '../utils/learning-agenda';
  import type { AgendaFeed, AgendaSessions, MyLearningPaths } from '../utils/types';

  const pathsApi = new AgendaPathsApi();
  const practiceApi = new MyPracticeAssignmentsApi();
  const sessionsApi = new AgendaSessionsApi();
  let paths = $state<AgendaFeed<MyLearningPaths>>({ status: 'loading' });
  let practice = $state<AgendaFeed<MyPracticeAssignments>>({ status: 'loading' });
  let sessions = $state<AgendaFeed<AgendaSessions>>({ status: 'loading' });
  let pathsAttempt = $state(0);
  let practiceAttempt = $state(0);
  let sessionsAttempt = $state(0);
  let now = $state(new Date());
  const vietnamDay = $derived(getVietnamDate(now));

  const groups = $derived(
    groupLearningAgenda(
      paths.status === 'ready' ? paths.rows : [],
      practice.status === 'ready' ? practice.rows : [],
      now,
      sessions.status === 'ready' ? sessions.rows.items : []
    )
  );
  const fullyLoaded = $derived(paths.status === 'ready' && practice.status === 'ready' && sessions.status === 'ready');
  const hasItems = $derived(AGENDA_GROUPS.some((group) => groups[group].length > 0));
  const atPracticeLimit = $derived(practice.status === 'ready' && practice.rows.length === AGENDA_PRACTICE_LIMIT);
  const sessionsTruncated = $derived(sessions.status === 'ready' && sessions.rows.truncated);
  const dateFormatter = $derived(new Intl.DateTimeFormat($locale || 'vi', { dateStyle: 'medium', timeZone: 'UTC' }));
  const sessionFormatter = $derived(
    new Intl.DateTimeFormat($locale || 'vi', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: 'Asia/Ho_Chi_Minh'
    })
  );

  $effect(() => {
    const timer = setInterval(() => (now = new Date()), 60_000);
    return () => clearInterval(timer);
  });

  $effect(() => {
    const attempt = pathsAttempt;
    const controller = new AbortController();
    untrack(() => void loadPaths(attempt, controller.signal));
    return () => controller.abort();
  });

  $effect(() => {
    const attempt = practiceAttempt;
    const controller = new AbortController();
    untrack(() => void loadPractice(attempt, controller.signal));
    return () => controller.abort();
  });

  $effect(() => {
    const attempt = sessionsAttempt;
    const organizationId = $currentOrg.id;
    const profileId = $profile.id;
    const day = vietnamDay;
    if (!organizationId || !profileId) return;

    const controller = new AbortController();
    untrack(() => void loadSessions(attempt, organizationId, profileId, day, controller.signal));
    return () => controller.abort();
  });

  async function loadPaths(attempt: number, signal: AbortSignal) {
    paths = { status: 'loading' };
    const rows = await pathsApi.load(signal);
    if (signal.aborted || attempt !== pathsAttempt) return;

    paths = rows === null ? { status: 'error' } : { status: 'ready', rows };
  }

  async function loadPractice(attempt: number, signal: AbortSignal) {
    practice = { status: 'loading' };
    const rows = await practiceApi.load(signal, AGENDA_PRACTICE_LIMIT);
    if (signal.aborted || attempt !== practiceAttempt) return;

    practice = rows === null ? { status: 'error' } : { status: 'ready', rows };
  }

  async function loadSessions(attempt: number, organizationId: string, profileId: string, day: string, signal: AbortSignal) {
    sessions = { status: 'loading' };
    const rows = await sessionsApi.load(signal, organizationId);
    if (signal.aborted || attempt !== sessionsAttempt || organizationId !== $currentOrg.id || profileId !== $profile.id || day !== vietnamDay) return;

    now = new Date();
    sessions = rows === null ? { status: 'error' } : { status: 'ready', rows };
  }
</script>

<div class="mx-auto grid w-full max-w-3xl min-w-0 gap-5" data-testid="learning-agenda">
  {#if paths.status === 'loading'}
    <p role="status" class="ui:text-muted-foreground text-sm">{$t('learning_agenda.paths_loading')}</p>
  {:else if paths.status === 'error'}
    <div role="alert" class="ui:bg-card flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
      <p class="text-sm">{$t('learning_agenda.paths_error')}</p>
      <Button variant="outline" size="sm" class="min-h-10" onclick={() => pathsAttempt++}>
        {$t('mp_workspace.retry')}
      </Button>
    </div>
  {/if}

  {#if sessionsTruncated}
    <p role="status" class="ui:text-muted-foreground text-sm">{$t('learning_agenda.sessions_limit', { limit: sessions.status === 'ready' ? sessions.rows.limit : 0 })}</p>
  {/if}
  {#if practice.status === 'loading'}
    <p role="status" class="ui:text-muted-foreground text-sm">{$t('learning_agenda.practice_loading')}</p>
  {:else if practice.status === 'error'}
    <div role="alert" class="ui:bg-card flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
      <p class="text-sm">{$t('learning_agenda.practice_error')}</p>
      <Button variant="outline" size="sm" class="min-h-10" onclick={() => practiceAttempt++}>
        {$t('mp_workspace.retry')}
      </Button>
    </div>
  {/if}

  {#if sessions.status === 'loading'}
    <p role="status" class="ui:text-muted-foreground text-sm">{$t('learning_agenda.sessions_loading')}</p>
  {:else if sessions.status === 'error'}
    <div role="alert" class="ui:bg-card flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
      <p class="text-sm">{$t('learning_agenda.sessions_error')}</p>
      <Button variant="outline" size="sm" class="min-h-10" onclick={() => sessionsAttempt++}>
        {$t('mp_workspace.retry')}
      </Button>
    </div>
  {/if}

  {#if atPracticeLimit}
    <div role="status" class="ui:bg-muted/40 flex flex-wrap items-center gap-2 rounded-xl border p-4 text-sm">
      <p class="min-w-0 flex-1">{$t('learning_agenda.practice_limit')}</p>
      <Button href="/lms/practice" variant="outline" size="sm" class="min-h-10">
        {$t('practice.home_assignments.view_all')}
      </Button>
    </div>
  {/if}

  {#if fullyLoaded && !hasItems}
    <div class="ui:bg-card grid justify-items-center gap-3 rounded-xl border p-8 text-center" role="status">
      <CalendarDays class="ui:text-muted-foreground size-8" aria-hidden="true" />
      <p class="font-semibold">{$t('learning_agenda.empty')}</p>
      <p class="ui:text-muted-foreground text-sm">{$t('learning_agenda.empty_description')}</p>
    </div>
  {:else}
    {#each AGENDA_GROUPS as group (group)}
      {#if groups[group].length}
        <section aria-labelledby={'agenda-' + group} data-testid={'agenda-' + group} class="min-w-0 space-y-3">
          <h2 id={'agenda-' + group} class="flex items-center gap-2 text-base font-semibold">
            <span class={group === 'overdue' ? 'ui:text-warning-foreground' : ''}>
              {$t('learning_agenda.groups.' + group)}
            </span>
            <Badge variant="secondary">{groups[group].length}</Badge>
          </h2>
          <ul class="ui:bg-card ui:divide-border divide-y overflow-hidden rounded-xl border">
            {#each groups[group] as item (item.id)}
              <li class="min-w-0">
                <a
                  href={item.href}
                  class="ui:hover:bg-muted/50 ui:focus-visible:ring-ring grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4 focus-visible:ring-2 focus-visible:ring-inset"
                  data-testid={'agenda-item-' + item.kind}
                >
                  <div class="min-w-0 space-y-2">
                    <div class="flex flex-wrap items-center gap-2 text-xs">
                      {#if item.kind === 'session'}
                        <time datetime={item.startsAt} class="ui:text-muted-foreground tabular-nums">
                          {sessionFormatter.format(new Date(item.startsAt))}
                        </time>
                        {#if item.sessionStatus}
                          <Badge
                            variant={item.sessionStatus === 'attending' ? 'success' : item.sessionStatus === 'waiting' ? 'warning' : item.sessionStatus === 'live' ? 'info' : 'secondary'}
                            data-testid="agenda-session-status"
                            data-status={item.sessionStatus}
                          >{$t('learning_agenda.session_status.' + item.sessionStatus)}</Badge>
                        {:else}
                          <Badge variant="secondary">{$t('learning_agenda.kind.session')}</Badge>
                        {/if}
                      {:else}
                        <Badge variant="secondary">{$t('learning_agenda.kind.' + item.kind)}</Badge>
                        <time datetime={item.date} class="ui:text-muted-foreground tabular-nums">
                          {$t('practice.home_assignments.due', {
                            date: dateFormatter.format(new Date(item.date + 'T00:00:00Z'))
                          })}
                        </time>
                      {/if}
                    </div>
                    <p class="font-semibold break-words">{item.title}</p>
                    {#if item.targetTitle}
                      <p class="ui:text-muted-foreground text-sm break-words">
                        {item.kind === 'session'
                          ? item.targetTitle
                          : $t('learning_agenda.next_course', { title: item.targetTitle })}
                      </p>
                    {/if}
                    <p class="ui:text-primary text-sm font-medium">
                      {$t(
                        item.kind === 'session'
                          ? 'learning_agenda.open_session_lesson'
                          : item.kind === 'path'
                            ? 'learning_paths.continue_course'
                            : 'practice.home_assignments.open'
                      )}
                    </p>
                  </div>
                  <ArrowRight class="ui:text-muted-foreground size-5 shrink-0" aria-hidden="true" />
                </a>
              </li>
            {/each}
          </ul>
        </section>
      {/if}
    {/each}
  {/if}
  <PersonalSkillAgenda {now} />
</div>
