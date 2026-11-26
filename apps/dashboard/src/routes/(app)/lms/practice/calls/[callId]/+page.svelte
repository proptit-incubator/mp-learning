<script lang="ts">
  import { page } from '$app/state';
  import { PracticeReviewPage } from '$features/practice/pages';
  import { t } from '$lib/utils/functions/translations';
  import { pathQaReportHref, readPathQaContext, readPathQaReportScope } from '$features/employees/utils/learning-path-qa-context';

  const callId = $derived(page.params.callId as string);
  const fromFeedback = $derived(page.url.searchParams.get('from') === 'coaching-feedback');
  const qaContext = $derived(readPathQaContext(page.url.searchParams));
  const qaReportHref = $derived(
    qaContext ? pathQaReportHref(readPathQaReportScope(page.url.searchParams, 'team'), qaContext, callId) : undefined
  );

  function retryHref(scenarioId: string) {
    return `/lms/practice/${scenarioId}`;
  }
</script>

<svelte:head>
  <title>{$t('practice.review.title')} · MP Learning</title>
</svelte:head>

<PracticeReviewPage
  {callId}
  backHref={fromFeedback ? '/lms/practice/coaching-feedback' : '/lms/practice'}
  backLabel={$t(fromFeedback ? 'practice.coaching_feedback.back' : 'practice.call.back_to_catalog')}
  {retryHref}
  {qaReportHref}
/>
