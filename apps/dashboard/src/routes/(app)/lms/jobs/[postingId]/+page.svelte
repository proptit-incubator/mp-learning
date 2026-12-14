<script lang="ts">
  import { page } from '$app/state';
  import { JobPostingDetailPage } from '$features/job-postings/pages';

  const postingId = $derived(page.params.postingId as string);
</script>

{#key postingId}
  <JobPostingDetailPage {postingId} />
{/key}
