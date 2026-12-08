<script lang="ts">
  import ManagerAccessGuard from '$features/employees/components/manager-access-guard.svelte';
  import CertificateRegisterPage from '$features/certificate-register/pages/certificate-register.svelte';
</script>

<ManagerAccessGuard allow={(access) => access.canViewOrgReports || access.isManager}>
  <CertificateRegisterPage employeesPath="/lms/employees" />
</ManagerAccessGuard>
