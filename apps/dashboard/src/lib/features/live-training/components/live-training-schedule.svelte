<script lang="ts">
  import { untrack } from 'svelte';
  import { page } from '$app/state';
  import { Badge } from '@cio/ui/base/badge';
  import { Button } from '@cio/ui/base/button';
  import { Skeleton } from '@cio/ui/base/skeleton';
  import CalendarDaysIcon from '@lucide/svelte/icons/calendar-days';
  import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
  import { ContentType } from '@cio/utils/constants/content';
  import { getContentEditRoute } from '$features/course/utils/content';
  import { locale, t } from '$lib/utils/functions/translations';
  import { LiveTrainingApi } from '../api/live-training.svelte';
  import type { LiveTrainingMode, LiveTrainingSession } from '../utils/types';
  import LiveTrainingRsvpRoster from './live-training-rsvp-roster.svelte';

  const api = new LiveTrainingApi();
  let sessions = $state<LiveTrainingSession[] | null>(null);
  let failed = $state(false);
  let attempt = $state(0);
  let now = $state(Date.now());
  const mode: LiveTrainingMode = $derived(
    page.url.searchParams.get('mode') === 'recently-ended' ? 'recently-ended' : 'upcoming'
  );
  const recentlyEnded = $derived(mode === 'recently-ended');

  const dateFormatter = $derived(
    new Intl.DateTimeFormat($locale || 'vi', { dateStyle: 'full', timeZone: 'Asia/Ho_Chi_Minh' })
  );
  const timeFormatter = $derived(
    new Intl.DateTimeFormat($locale || 'vi', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' })
  );
  const dateTimeFormatter = $derived(
    new Intl.DateTimeFormat($locale || 'vi', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Ho_Chi_Minh'
    })
  );
  const days = $derived.by(() => {
    const byDay = new Map<string, LiveTrainingSession[]>();
    for (const session of sessions ?? []) {
      const end = Date.parse(session.endsAt);
      if (recentlyEnded ? end > now || end < now - 7 * 86_400_000 : end <= now) continue;

      const date = dateFormatter.format(new Date(recentlyEnded ? session.endsAt : session.startsAt));
      const existing = byDay.get(date) ?? [];
      existing.push(session);
      byDay.set(date, existing);
    }
    return [...byDay.entries()];
  });

  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), 30_000);
    return () => clearInterval(timer);
  });

  $effect(() => {
    const requestedAttempt = attempt;
    const requestedMode = mode;
    const controller = new AbortController();
    untrack(() => void load(requestedAttempt, requestedMode, controller.signal));
    return () => controller.abort();
  });

  async function load(requestedAttempt: number, requestedMode: LiveTrainingMode, signal: AbortSignal) {
    sessions = null;
    failed = false;
    const rows = await api.load(requestedMode, signal);
    if (signal.aborted || requestedAttempt !== attempt || requestedMode !== mode) return;

    now = Date.now();
    sessions = rows;
    failed = rows === null;
  }

  function formatSessionTime(value: string, day: string) {
    const date = new Date(value);
    return dateFormatter.format(date) === day ? timeFormatter.format(date) : dateTimeFormatter.format(date);
  }
</script>

<div class="grid w-full min-w-0 gap-6" data-testid="live-training-schedule">
  <div class="space-y-3">
    <nav aria-label={$t('live_training.window')} class="flex flex-wrap gap-2">
      <Button
        href={page.url.pathname}
        variant={recentlyEnded ? 'outline' : 'default'}
        aria-current={recentlyEnded ? undefined : 'page'}
        testId="live-training-upcoming">{$t('live_training.upcoming_window')}</Button
      >
      <Button
        href={`${page.url.pathname}?mode=recently-ended`}
        variant={recentlyEnded ? 'default' : 'outline'}
        aria-current={recentlyEnded ? 'page' : undefined}
        testId="live-training-recently-ended">{$t('live_training.recent_window')}</Button
      >
    </nav>
    <p class="ui:text-muted-foreground text-sm">
      {recentlyEnded ? $t('live_training.recent_description') : $t('live_training.upcoming_description')}
    </p>
  </div>
  {#if failed}
    <div role="alert" class="ui:bg-card flex flex-wrap items-center justify-between gap-4 rounded-xl border p-5">
      <p class="text-sm">{$t('live_training.error')}</p>
      <Button variant="outline" onclick={() => attempt++}>{$t('mp_workspace.retry')}</Button>
    </div>
  {:else if sessions === null}
    <div role="status" aria-label={$t('live_training.loading')} class="grid gap-3">
      {#each [0, 1, 2] as index (index)}
        <Skeleton class="h-28 w-full rounded-xl" />
      {/each}
    </div>
  {:else if days.length === 0}
    <div role="status" class="ui:bg-card grid justify-items-center gap-3 rounded-xl border px-6 py-12 text-center">
      <CalendarDaysIcon class="ui:text-muted-foreground size-9" aria-hidden="true" />
      <h2 class="font-semibold">
        {recentlyEnded ? $t('live_training.recent_empty_title') : $t('live_training.empty_title')}
      </h2>
      <p class="ui:text-muted-foreground max-w-md text-sm">
        {recentlyEnded ? $t('live_training.recent_description') : $t('live_training.empty_description')}
      </p>
      <Button variant="outline" onclick={() => attempt++}>{$t('live_training.refresh')}</Button>
    </div>
  {:else}
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="ui:text-muted-foreground text-sm">{$t('live_training.timezone')}</p>
      <Button variant="outline" size="sm" onclick={() => attempt++}>{$t('live_training.refresh')}</Button>
    </div>
    {#each days as [date, daySessions] (date)}
      <section class="min-w-0 space-y-3">
        <h2 class="text-sm font-semibold">{date}</h2>
        <ul class="ui:bg-card ui:divide-border divide-y overflow-hidden rounded-xl border">
          {#each daySessions as session (session.lessonId)}
            {@const running = !recentlyEnded && Date.parse(session.startsAt) <= now}
            <li class="grid min-w-0 gap-3 p-4 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:items-center sm:gap-5 sm:p-5">
              <div class="min-w-0 space-y-1">
                <p class="flex flex-wrap items-baseline gap-x-2 text-sm tabular-nums">
                  <span class="ui:text-muted-foreground text-xs">{$t('live_training.starts_at')}</span>
                  <time datetime={session.startsAt} class="font-semibold"
                    >{formatSessionTime(session.startsAt, date)}</time
                  >
                </p>
                <p class="flex flex-wrap items-baseline gap-x-2 text-sm tabular-nums">
                  <span class="ui:text-muted-foreground text-xs">{$t('live_training.ends_at')}</span>
                  <time datetime={session.endsAt} class="font-semibold">{formatSessionTime(session.endsAt, date)}</time>
                </p>
                {#if session.sessionDurationMinutes !== null}
                  <p class="ui:text-muted-foreground text-xs">
                    {$t('live_training.duration', { minutes: session.sessionDurationMinutes })}
                  </p>
                {:else}
                  <p class="ui:text-muted-foreground text-xs">{$t('live_training.duration_unset')}</p>
                {/if}
              </div>
              <div class="min-w-0 space-y-2">
                <div class="flex flex-wrap gap-1.5">
                  <Badge variant={recentlyEnded ? 'secondary' : running ? 'success' : 'info'}>
                    {recentlyEnded
                      ? $t('live_training.ended')
                      : running
                        ? $t('live_training.running')
                        : $t('live_training.upcoming')}
                  </Badge>
                  <Badge variant={session.coursePublished ? 'outline' : 'warning'}>
                    {session.coursePublished ? $t('live_training.published') : $t('live_training.draft')}
                  </Badge>
                  {#if session.lessonUnlocked === false}
                    <Badge variant="secondary">{$t('live_training.hidden_lesson')}</Badge>
                  {/if}
                </div>
                <div class="min-w-0 space-y-1">
                  <h3 class="font-semibold break-words">{session.lessonTitle}</h3>
                  <p class="ui:text-muted-foreground text-sm break-words">{session.courseTitle}</p>
                </div>
                {#if !recentlyEnded && !running && session.rsvpCounts}
                  <div class="flex min-w-0 flex-wrap items-center gap-1.5" data-testid="live-training-rsvp-counts">
                    <span class="ui:text-muted-foreground text-xs">{$t('live_training.rsvp.title')}</span>
                    <Badge variant="success"
                      >{session.sessionConfirmationCapacity === null
                        ? $t('live_training.rsvp.attending_count', { count: session.rsvpCounts.attending })
                        : $t('live_training.rsvp.attending_capacity', {
                            count: session.rsvpCounts.attending,
                            capacity: session.sessionConfirmationCapacity
                          })}</Badge
                    >
                    {#if session.sessionConfirmationCapacity !== null || session.rsvpCounts.waiting > 0}
                      <Badge variant="info"
                        >{$t('live_training.rsvp.waiting_count', { count: session.rsvpCounts.waiting })}</Badge
                      >
                    {/if}
                    <Badge variant="outline"
                      >{$t('live_training.rsvp.unable_count', { count: session.rsvpCounts.unable })}</Badge
                    >
                    <Badge variant="secondary"
                      >{$t('live_training.rsvp.no_response_count', { count: session.rsvpCounts.noResponse })}</Badge
                    >
                    <LiveTrainingRsvpRoster {session} onRefreshSchedule={() => attempt++} />
                  </div>
                  {#if session.sessionConfirmationCapacity !== null && session.rsvpCounts.attending > session.sessionConfirmationCapacity}
                    <p class="ui:text-muted-foreground text-xs">
                      {$t('live_training.rsvp.over_capacity')}
                    </p>
                  {/if}
                {/if}
              </div>
              <Button
                href={recentlyEnded
                  ? `/courses/${session.courseId}/attendance?lessonId=${encodeURIComponent(session.lessonId)}`
                  : getContentEditRoute(session.courseId, { id: session.lessonId, type: ContentType.Lesson })}
                variant="outline"
                size="sm"
                class="min-h-10 justify-between sm:justify-center"
              >
                {recentlyEnded ? $t('live_training.open_attendance') : $t('live_training.open_lesson')}<ArrowRightIcon
                  aria-hidden="true"
                />
              </Button>
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  {/if}
</div>
