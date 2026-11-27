<script lang="ts">
  import { page } from '$app/state';
  import { currentOrg } from '$lib/utils/store/org';
  import { profile } from '$lib/utils/store/user';
  import { t } from '$lib/utils/functions/translations';
  import CoachPage from '$features/coach/pages/coach.svelte';
</script>

<svelte:head>
  <title>{$t('learning_coach.title')} · MP Learning</title>
</svelte:head>

{#key `${$currentOrg.id}:${$profile.id}:${page.url.search}`}
  {#if $currentOrg.id && $profile.id}
    <CoachPage skillId={page.url.searchParams.get('skill')} callId={page.url.searchParams.get('call')} />
  {/if}
{/key}
