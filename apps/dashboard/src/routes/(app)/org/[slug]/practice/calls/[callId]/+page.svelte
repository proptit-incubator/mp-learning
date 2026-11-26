<script lang="ts">
  import { page } from '$app/state';
  import { PracticeReviewPage } from '$features/practice/pages';
  import { t } from '$lib/utils/functions/translations';
  import { practiceResultsBackHref } from '$features/practice/utils/practice-results-context';
  import {
    pathQaReportHref,
    readPathQaContext,
    readPathQaReportScope
  } from '$features/employees/utils/learning-path-qa-context';

  const callId = $derived(page.params.callId as string);
  const backHref = $derived(practiceResultsBackHref(page.url.searchParams));
  const qaContext = $derived(readPathQaContext(page.url.searchParams));
  const qaReportHref = $derived(
    qaContext
      ? pathQaReportHref(readPathQaReportScope(page.url.searchParams, 'organization'), qaContext, callId)
      : undefined
  );
</script>

<svelte:head>
  <title>{$t('practice.review.title')} · MP Learning</title>
</svelte:head>

<PracticeReviewPage {callId} {backHref} backLabel={$t('practice.admin.title')} {qaReportHref} />
