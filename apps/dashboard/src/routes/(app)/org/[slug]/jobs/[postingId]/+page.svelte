<script lang="ts">
  import { page } from '$app/state';
  import { JobPostingApplicationsPage } from '$features/job-postings/pages';

  const postingId = $derived(page.params.postingId as string);
</script>

{#key postingId}
  <JobPostingApplicationsPage {postingId} />
{/key}
