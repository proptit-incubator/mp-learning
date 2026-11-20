<script lang="ts">
  import { page } from '$app/state';
  import { MemberSkillsPage } from '$features/skills/pages';
</script>

{#key page.params.profileId}
  <MemberSkillsPage profileId={page.params.profileId ?? ''} />
{/key}
