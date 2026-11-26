<script lang="ts">
  import { page } from '$app/state';
  import { RoleJourneyPage } from '$features/skills/pages';

  const jobRoleId = $derived(page.params.roleId as string);
</script>

{#key jobRoleId}
  <RoleJourneyPage {jobRoleId} />
{/key}
