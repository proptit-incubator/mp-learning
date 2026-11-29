<script lang="ts">
  import Office2dPage from '$features/office/pages/office-2d.svelte';
  import { t } from '$lib/utils/functions/translations';
</script>

<svelte:head>
  <title>{$t('office.page_title')} · MP Learning</title>
</svelte:head>

<Office2dPage />
