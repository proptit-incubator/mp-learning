<script lang="ts">
  import ManagerAccessGuard from '$features/employees/components/manager-access-guard.svelte';
  import { TeamSkillsPage } from '$features/skills/pages';
</script>

<ManagerAccessGuard allow={(access) => access.canViewOrgReports || access.isManager}>
  <TeamSkillsPage />
</ManagerAccessGuard>
