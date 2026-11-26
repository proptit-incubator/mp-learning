<script lang="ts">
  import CoachingFeedbackPage from '$features/practice/pages/coaching-feedback.svelte';
  import { t } from '$lib/utils/functions/translations';
</script>

<svelte:head>
  <title>{$t('practice.coaching_feedback.title')} · MP Learning</title>
</svelte:head>

<CoachingFeedbackPage />
