<script lang="ts">
  import { page } from '$app/state';
  import { SkillDetailPage } from '$features/skills/pages';

  const skillId = $derived(page.params.skillId as string);
</script>

{#key skillId}
  <SkillDetailPage {skillId} />
{/key}
