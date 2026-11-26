<script lang="ts">
  import { LiveSessionCard, type LiveSessionLabels } from '@cio/ui/custom/live-session-card';
  import { locale, supportedLocale, t } from '$lib/utils/functions/translations';
  import { DEFAULT_SESSION_DURATION_MINUTES, getLiveSessionPhase } from '@cio/utils/functions/live-session';
  import { liveSessionClock } from '$features/course/utils/live-session-phase';
  import type { LiveSessionRsvpScope } from '$features/course/utils/types';
  import LiveSessionRsvp from './live-session-rsvp.svelte';

  interface Props {
    title: string;
    callUrl: string;
    lessonAt: string;
    timezone?: string | null;
    durationMinutes?: number | null;
    recordingUrl?: string | null;
    internalLearner: boolean;
    rsvp?: LiveSessionRsvpScope;
  }

  let {
    title,
    callUrl,
    lessonAt,
    timezone = null,
    durationMinutes = null,
    recordingUrl = null,
    internalLearner,
    rsvp
  }: Props = $props();

  const status = $derived(
    getLiveSessionPhase({ callUrl, lessonAt, sessionDurationMinutes: durationMinutes }, $liveSessionClock) ?? undefined
  );

  const internalCalendar = $derived(
    internalLearner
      ? {
          courseId: rsvp?.courseId ?? '',
          lessonId: rsvp?.lessonId ?? '',
          downloadLabel: $t('course.navItem.lessons.session.download_calendar'),
          summary: $t('course.navItem.lessons.session.calendar_summary'),
          help: $t('course.navItem.lessons.session.calendar_help')
        }
      : undefined
  );

  const formatLocale = $derived(supportedLocale($locale) === 'vi' ? 'vi-VN' : 'en-US');
  const labels: LiveSessionLabels = $derived({
    liveNow: $t('course.navItem.lessons.session.live_now'),
    liveSession: $t('course.navItem.lessons.session.live_event'),
    providerFallback: $t('course.navItem.lessons.session.live_session'),
    started: $t('course.navItem.lessons.session.started'),
    minAgo: $t('course.navItem.lessons.session.min_ago'),
    joinNow: $t('course.navItem.lessons.session.join_now'),
    copyLink: $t('course.navItem.lessons.session.copy_link'),
    copy: $t('course.navItem.lessons.session.copy'),
    addToCalendar: $t('course.navItem.lessons.session.add_to_calendar'),
    addGoogle: $t('course.navItem.lessons.session.add_google'),
    addOutlook: $t('course.navItem.lessons.session.add_outlook'),
    addOffice365: $t('course.navItem.lessons.session.add_office365'),
    addYahoo: $t('course.navItem.lessons.session.add_yahoo'),
    addApple: $t('course.navItem.lessons.session.add_apple'),
    startsIn: $t('course.navItem.lessons.session.starts_in'),
    sessionEnded: $t('course.navItem.lessons.session.session_ended'),
    watchRecording: $t('course.navItem.lessons.session.watch_recording')
  });
</script>

<LiveSessionCard
  {title}
  {callUrl}
  {lessonAt}
  locale={formatLocale}
  timezone={timezone || 'Asia/Ho_Chi_Minh'}
  durationMinutes={durationMinutes ?? DEFAULT_SESSION_DURATION_MINUTES}
  {recordingUrl}
  {status}
  {labels}
  {internalCalendar}
/>

{#if rsvp && status === 'upcoming'}
  {#key `${rsvp.organizationId}:${rsvp.profileId}:${rsvp.courseId}:${rsvp.lessonId}:${rsvp.revision}:${lessonAt}:${callUrl}`}
    <LiveSessionRsvp
      scope={rsvp}
      {lessonAt}
      {timezone}
      durationMinutes={durationMinutes ?? DEFAULT_SESSION_DURATION_MINUTES}
    />
  {/key}
{/if}
