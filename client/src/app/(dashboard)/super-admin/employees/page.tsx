import ExecutiveEmployeesPage from "@/components/modules/executive/ExecutiveEmployeesPage";

export default function Page() {
  return (
    <ExecutiveEmployeesPage
      viewPathPrefix="/super-admin/employees"
      editPathPrefix="/super-admin/employee-master"
      showMovementHistoryFilter
    />
  );
}
