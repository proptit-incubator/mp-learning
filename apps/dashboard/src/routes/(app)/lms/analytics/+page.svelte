<script lang="ts">
  import ManagerAccessGuard from '$features/employees/components/manager-access-guard.svelte';
  import LearningAnalyticsPage from '$features/analytics/pages/learning-analytics.svelte';
</script>

<ManagerAccessGuard allow={(access) => access.canViewOrgReports || access.isManager}>
  <LearningAnalyticsPage employeesPath="/lms/employees" />
</ManagerAccessGuard>
