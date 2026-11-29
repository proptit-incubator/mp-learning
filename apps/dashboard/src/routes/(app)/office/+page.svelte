<script lang="ts">
  import Office3dPage from '$features/office/pages/office-3d.svelte';
  import { t } from '$lib/utils/functions/translations';
</script>

<svelte:head>
  <title>{$t('office.page_title')} · MP Learning</title>
</svelte:head>

<Office3dPage />
