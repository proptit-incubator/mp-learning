<script lang="ts">
  import { page } from '$app/state';
  import { OnboardingPathWorkspacePage } from '$features/onboarding-paths/pages';

  const pathId = $derived(page.params.pathId as string);
</script>

{#key pathId}
  <OnboardingPathWorkspacePage {pathId} />
{/key}
