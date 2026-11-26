<script lang="ts">
  import { onMount } from 'svelte';
  import CheckIcon from '@lucide/svelte/icons/check';
  import { Button } from '@cio/ui/base/button';
  import { locale, t } from '$lib/utils/functions/translations';
  import { LiveSessionRsvpApi } from '$features/course/api/live-session-rsvp.svelte';
  import type { LiveSessionRsvpScope } from '$features/course/utils/types';

  let {
    scope,
    lessonAt,
    timezone,
    durationMinutes
  }: { scope: LiveSessionRsvpScope; lessonAt: string; timezone: string | null; durationMinutes: number } = $props();
  const api = new LiveSessionRsvpApi();
  const start = $derived(new Date(lessonAt));
  const end = $derived(new Date(start.getTime() + durationMinutes * 60_000));
  const formatter = $derived(
    new Intl.DateTimeFormat($locale || 'vi', {
      timeZone: timezone || undefined,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short'
    })
  );

  onMount(() => {
    void api.load(scope, lessonAt);
    return () => api.cancel();
  });
</script>

{#if api.session || api.isLoading || api.requiresRefresh}
  <fieldset
    class="ui:bg-card ui:border-border mt-3 min-w-0 space-y-3 rounded-xl border p-3 sm:p-4"
    data-testid="live-session-rsvp"
  >
    <legend class="px-1 text-sm font-semibold">{$t('live_training.rsvp.title')}</legend>
    {#if api.requiresRefresh}
      <p role="alert" class="ui:text-danger-foreground text-sm">
        {$t(api.feedback === 'stale' ? 'live_training.rsvp.stale' : 'live_training.rsvp.error')}
      </p>
      <Button type="button" variant="outline" size="sm" class="min-h-11" onclick={() => window.location.reload()}>
        {$t('live_training.rsvp.refresh_lesson')}
      </Button>
    {:else if api.session}
      <p class="ui:text-muted-foreground text-sm">
        {$t(api.session.capacity === null ? 'live_training.rsvp.guidance' : 'live_training.rsvp.capped_guidance')}
      </p>
      <p class="text-sm font-medium" data-testid="live-session-rsvp-window">
        <time datetime={start.toISOString()}>{formatter.format(start)}</time>
        –
        <time datetime={end.toISOString()}>{formatter.format(end)}</time>
      </p>
      {#if api.session.capacity !== null}
        <p class="ui:text-muted-foreground text-sm" data-testid="live-session-rsvp-capacity">
          {$t('live_training.rsvp.capacity', { capacity: api.session.capacity })}
        </p>
        {#if api.session.fullyBooked}
          <p class="text-sm font-medium" data-testid="live-session-rsvp-full">
            {$t('live_training.rsvp.full')}
          </p>
        {/if}
      {/if}
      {#if api.feedback === 'full'}
        <p role="alert" class="ui:text-danger-foreground text-sm">
          {$t('live_training.rsvp.capacity_conflict')}
        </p>
      {:else if api.feedback === 'waitlist-unavailable'}
        <p role="alert" class="ui:text-danger-foreground text-sm">
          {$t('live_training.rsvp.waitlist_conflict')}
        </p>
      {/if}
      {#if api.canJoinWaitlist || api.session.response === 'waiting'}
        <div class="ui:bg-muted/50 ui:border-border grid min-w-0 gap-2 rounded-lg border p-3">
          <p class="text-sm font-semibold" data-testid="live-session-rsvp-waitlist-status">
            {$t(api.session.response === 'waiting' ? 'live_training.rsvp.waiting' : 'live_training.rsvp.waitlist_title')}
          </p>
          <p class="ui:text-muted-foreground text-sm">{$t('live_training.rsvp.waitlist_guidance')}</p>
          {#if api.canJoinWaitlist}
            <Button
              type="button"
              variant={api.session.response === 'waiting' ? 'light-default' : 'default'}
              size="sm"
              class="min-h-11 max-w-full justify-self-start"
              disabled={api.isLoading}
              aria-pressed={api.session.response === 'waiting'}
              testId="live-session-rsvp-waiting"
              onclick={() => api.respond(scope, 'waiting')}
            >
              {#if api.session.response === 'waiting'}<CheckIcon aria-hidden="true" />{/if}
              {$t(api.session.response === 'waiting' ? 'live_training.rsvp.waiting' : 'live_training.rsvp.join_waitlist')}
            </Button>
          {/if}
        </div>
      {/if}
      <div class="flex min-w-0 flex-wrap gap-2" aria-busy={api.isLoading}>
        <Button
          type="button"
          variant={api.session.response === 'attending'
            ? 'light-default'
            : api.session.response === null && !api.session.fullyBooked
              ? 'default'
              : 'outline'}
          size="sm"
          class="min-h-11 max-w-full"
          disabled={api.isLoading || (api.session.fullyBooked && api.session.response !== 'attending')}
          aria-pressed={api.session.response === 'attending'}
          testId="live-session-rsvp-attending"
          onclick={() => api.respond(scope, 'attending')}
        >
          {#if api.session.response === 'attending'}<CheckIcon aria-hidden="true" />{/if}
          {$t('live_training.rsvp.attending')}
        </Button>
        <Button
          type="button"
          variant={api.session.response === 'unable' ? 'light-default' : 'outline'}
          size="sm"
          class="min-h-11 max-w-full"
          disabled={api.isLoading}
          aria-pressed={api.session.response === 'unable'}
          testId="live-session-rsvp-unable"
          onclick={() => api.respond(scope, 'unable')}
        >
          {#if api.session.response === 'unable'}<CheckIcon aria-hidden="true" />{/if}
          {$t('live_training.rsvp.unable')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          class="min-h-11 max-w-full"
          disabled={api.isLoading || api.session.response === null}
          testId="live-session-rsvp-clear"
          onclick={() => api.respond(scope, null)}
        >
          {$t(api.session.response === 'waiting' ? 'live_training.rsvp.leave_waitlist' : 'live_training.rsvp.clear')}
        </Button>
      </div>
      {#if api.canJoinWaitlist || api.session.response === 'waiting'}
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="min-h-11 max-w-full"
          disabled={api.isLoading}
          testId="live-session-rsvp-refresh"
          onclick={() => api.load(scope, lessonAt)}
        >
          {$t('live_training.rsvp.refresh_availability')}
        </Button>
      {/if}
      <p role="status" class="ui:text-muted-foreground text-sm">
        {#if api.isLoading}
          {$t('live_training.rsvp.saving')}
        {:else if api.session.response === 'waiting'}
          {$t('live_training.rsvp.waiting_status')}
        {:else if api.feedback === 'saved'}
          {$t(api.session.response === null ? 'live_training.rsvp.cleared' : 'live_training.rsvp.saved')}
        {:else if api.session.response === null}
          {$t('live_training.rsvp.no_response')}
        {/if}
      </p>
    {:else}
      <p role="status" class="ui:text-muted-foreground text-sm">{$t('live_training.rsvp.loading')}</p>
    {/if}
  </fieldset>
{/if}
