<script lang="ts">
  import ManagerAccessGuard from '$features/employees/components/manager-access-guard.svelte';
  import EmployeesPage from '$features/employees/pages/employees.svelte';
</script>

<ManagerAccessGuard allow={(access) => access.canManagePeople || access.canAssignTraining || access.isManager}>
  <EmployeesPage />
</ManagerAccessGuard>
